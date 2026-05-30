import { END, START, type ConditionalEdgeRouter, type GraphNode, StateGraph } from '@langchain/langgraph';
import type {
  InterviewAnswerTurn,
  InterviewDecision,
  InterviewQuestionBlueprint,
  InterviewQuestionGenerationOutput,
  InterviewRoleSummary,
  InterviewSessionSummary,
  InterviewSilentScore,
} from './interview-types';
import {
  buildAdaptiveQuestionOverlay,
  loadInterviewAdaptationProfile,
} from './adaptation';
import {
  createInterviewSessionMetadata,
  createInterviewSummary,
  interviewStateAnnotation,
  type InterviewGraphStateAnnotation,
  type InterviewGraphStateValue,
} from './interview-state';

export type InterviewGraphNodeName =
  | 'blueprintSession'
  | 'generateNextQuestion'
  | 'evaluateAnswerSilently'
  | 'decideFollowUpAdvanceEnd'
  | 'finalizeSessionSummary';

export type InterviewGraphContext = Record<string, unknown>;

const nowIso = (): string => new Date().toISOString();

const isDoneSignal = (value: string): boolean => {
  const normalized = value.trim().toLowerCase();
  return (
    normalized === 'done' ||
    normalized === 'i am done' ||
    normalized === "i'm done" ||
    normalized === 'that is all' ||
    normalized === 'finish' ||
    normalized === 'end'
  );
};

const stableQuestionId = (
  sessionId: string,
  index: number,
  suffix = 'question',
): string => `${suffix}-${sessionId || 'session'}-${index + 1}`;

const defaultRoleSummary = (state: InterviewGraphStateValue): InterviewRoleSummary =>
  state.jobDescriptionSummary ?? {
    roleTitle: 'Software Engineer',
    seniority: 'mid-level',
    companyName: undefined,
    requiredSkills: [],
    likelyInterviewThemes: [],
    companyEthosSignals: [],
    sourceUrl: state.sessionMetadata.jobDescriptionUrl || 'about:blank',
  };

const createQuestion = (
  state: InterviewGraphStateValue,
  input: InterviewQuestionGenerationOutput & {
    index: number;
    followUpToQuestionId?: string;
    askedAt?: string;
  },
): InterviewQuestionBlueprint => ({
  id: stableQuestionId(state.sessionMetadata.sessionId, input.index),
  index: input.index,
  questionText: input.questionText,
  questionType: input.questionType,
  confidence: input.confidence,
  followUpCandidate: input.followUpCandidate,
  targetSignals: input.targetSignals,
  rationale: input.rationale,
  askedAt: input.askedAt,
  followUpToQuestionId: input.followUpToQuestionId,
});

const applyAdaptiveOverlay = (
  question: InterviewQuestionBlueprint,
  overlay:
    | ReturnType<typeof buildAdaptiveQuestionOverlay>
    | null,
): InterviewQuestionBlueprint => {
  if (!overlay) {
    return question;
  }

  const questionText = [overlay.prependText, question.questionText, overlay.appendText]
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  return {
    ...question,
    questionText,
    targetSignals: [...new Set([...question.targetSignals, ...overlay.targetSignals])],
    rationale: question.rationale
      ? `${question.rationale} ${overlay.rationaleSuffix}`.trim()
      : overlay.rationaleSuffix,
  };
};

const askQuestion = (
  question: InterviewQuestionBlueprint,
): InterviewQuestionBlueprint => ({
  ...question,
  askedAt: question.askedAt ?? nowIso(),
});

const buildInitialQuestionPlan = (
  state: InterviewGraphStateValue,
  adaptationProfile: Awaited<ReturnType<typeof loadInterviewAdaptationProfile>>,
): InterviewQuestionBlueprint[] => {
  const summary = defaultRoleSummary(state);
  const primarySkill = summary.requiredSkills[0] ?? 'the core responsibilities of the role';
  const roleTitle = summary.roleTitle;
  const company = summary.companyName ? `at ${summary.companyName}` : 'here';

  const opening = applyAdaptiveOverlay(
    createQuestion(state, {
      index: 0,
      questionType: 'opening',
      questionText: `Give me the short version of your background and why you're a fit for ${roleTitle} ${company}.`,
      confidence: 0.9,
      followUpCandidate: true,
      targetSignals: ['motivation', 'clarity', 'relevance'],
      rationale: 'Establishes baseline communication and relevance to the role.',
    }),
    buildAdaptiveQuestionOverlay({
      profile: adaptationProfile,
      summary,
      mode: state.mode,
      slot: 'opening',
    }),
  );

  const core = applyAdaptiveOverlay(
    createQuestion(state, {
      index: 1,
      questionType: 'core',
      questionText: `Walk me through a recent example where you had to demonstrate ${primarySkill}. Don't hand-wave the hard parts.`,
      confidence: 0.88,
      followUpCandidate: true,
      targetSignals: ['depth', 'tradeoffs', 'execution'],
      rationale: 'Tests concrete technical or behavioral depth depending on mode.',
    }),
    buildAdaptiveQuestionOverlay({
      profile: adaptationProfile,
      summary,
      mode: state.mode,
      slot: 'core',
    }),
  );

  const wrapUp = applyAdaptiveOverlay(
    createQuestion(state, {
      index: 2,
      questionType: 'wrap_up',
      questionText:
        "What's the one thing I should be worried about after hearing your answers today?",
      confidence: 0.76,
      followUpCandidate: false,
      targetSignals: ['self-awareness', 'candor', 'reflection'],
      rationale: 'Ends with a blunt self-assessment prompt.',
    }),
    buildAdaptiveQuestionOverlay({
      profile: adaptationProfile,
      summary,
      mode: state.mode,
      slot: 'wrap_up',
    }),
  );

  return [opening, core, wrapUp];
};

const buildFollowUpQuestion = (
  state: InterviewGraphStateValue,
  nextIndex: number,
): InterviewQuestionBlueprint => {
  const evaluation = state.latestEvaluation;
  const currentQuestion = state.currentQuestion;
  const focusTag =
    evaluation?.weakSpotTags[0] ??
    evaluation?.conciseFeedback.split('.')[0]?.trim() ??
    'specifics';

  return createQuestion(state, {
    index: nextIndex,
    questionType: 'follow_up',
    questionText: currentQuestion
      ? `You said: "${currentQuestion.questionText}". Now get specific about ${focusTag} and give me the concrete detail you left out.`
      : `I want the concrete detail you left out about ${focusTag}.`,
    confidence: 0.92,
    followUpCandidate: false,
    targetSignals: evaluation?.weakSpotTags.length
      ? evaluation.weakSpotTags.slice(0, 3)
      : ['specificity', 'accuracy', 'ownership'],
    rationale: 'A follow-up probes weak or ambiguous parts of the answer.',
    followUpToQuestionId: currentQuestion?.id,
  });
};

const buildAdvanceQuestion = (
  state: InterviewGraphStateValue,
  nextIndex: number,
): InterviewQuestionBlueprint => {
  const plannedQuestion = state.questionPlan[nextIndex];
  if (plannedQuestion) {
    return createQuestion(state, {
      ...plannedQuestion,
      index: nextIndex,
    });
  }

  const summary = defaultRoleSummary(state);
  const primarySkill = summary.requiredSkills[0] ?? 'the role';

  return createQuestion(state, {
    index: nextIndex,
    questionType: nextIndex >= 2 ? 'wrap_up' : 'core',
    questionText:
      nextIndex >= 2
        ? 'We are out of runway. Give me your final concise closing statement.'
        : `Let's move on: how would you approach the next challenge around ${primarySkill}?`,
    confidence: 0.8,
    followUpCandidate: nextIndex < 2,
    targetSignals: ['progression', 'reasoning', 'readiness'],
    rationale: 'Keeps the interview moving when no follow-up is warranted.',
  });
};

const scoreAnswer = (
  state: InterviewGraphStateValue,
  answerText: string,
): InterviewSilentScore => {
  const words = answerText.trim().split(/\s+/).filter(Boolean);
  const fillerCounts = {
    um: answerText.match(/\bum\b/gi)?.length ?? 0,
    uh: answerText.match(/\buh\b/gi)?.length ?? 0,
    like: answerText.match(/\blike\b/gi)?.length ?? 0,
    youKnow: answerText.match(/\byou know\b/gi)?.length ?? 0,
    basically: answerText.match(/\bbasically\b/gi)?.length ?? 0,
  };

  const lengthScore = Math.min(10, Math.max(1, Math.round(words.length / 15)));
  const fillerPenalty =
    fillerCounts.um + fillerCounts.uh + fillerCounts.like + fillerCounts.youKnow + fillerCounts.basically;
  const communication = Math.max(1, 9 - fillerPenalty);
  const depth = Math.min(10, Math.max(1, words.length > 120 ? 9 : words.length > 60 ? 7 : 4));
  const structure = words.length > 45 ? 7 : 5;
  const technicalAccuracy = state.mode === 'technical' || state.mode === 'system-design' ? 7 : 6;
  const relevance = state.currentQuestion?.followUpCandidate ? 8 : 7;
  const overallScore = Number(
    ((communication + depth + structure + technicalAccuracy + relevance) / 5).toFixed(1),
  );

  const weakSpotTags: string[] = [];
  if (fillerPenalty > 2) weakSpotTags.push('filler_words');
  if (words.length < 25) weakSpotTags.push('low_depth');
  if (!/[A-Z]/.test(answerText)) weakSpotTags.push('weak_structure');

  const conciseFeedback =
    answerText.trim().length === 0
      ? 'No answer was provided.'
      : weakSpotTags.length > 0
        ? `Answer was thin or messy: ${weakSpotTags.join(', ')}.`
        : 'Solid answer, but it still needs sharper specifics and tighter framing.';

  return {
    answerId: `answer-${state.sessionMetadata.sessionId || 'session'}-${state.answers.length + 1}`,
    questionId: state.currentQuestion?.id ?? stableQuestionId(state.sessionMetadata.sessionId, state.currentQuestionIndex),
    evaluatedAt: nowIso(),
    score: {
      overallScore,
      communication,
      depth,
      structure,
      technicalAccuracy,
      relevance,
    },
    fillerWordCounts: fillerCounts,
    weakSpotTags,
    conciseFeedback,
    followUpRecommended: weakSpotTags.length > 0 || lengthScore < 4,
    confidence: 0.76,
  };
};

const buildSummary = (state: InterviewGraphStateValue): InterviewSessionSummary => {
  const answeredScores = state.silentScores.map((score) => score.score.overallScore);
  const overallScore = answeredScores.length
    ? Number(
        (answeredScores.reduce((sum, score) => sum + score, 0) / answeredScores.length).toFixed(1),
      )
    : 0;

  const allWeakSpots = Array.from(
    new Set(state.silentScores.flatMap((score) => score.weakSpotTags)),
  );
  const strongest = state.silentScores
    .filter((score) => score.score.overallScore >= 7)
    .map((score) => score.conciseFeedback)
    .slice(0, 3);

  return createInterviewSummary({
    sessionId: state.sessionMetadata.sessionId,
    completedAt: nowIso(),
    overallScore,
    averageSubScore: overallScore,
    questionCount: state.questions.length,
    answerCount: state.answers.length,
    strengths: strongest.length > 0 ? strongest : ['Completed the interview without derailing the flow.'],
    weakSpots: allWeakSpots,
    conciseSummary:
      allWeakSpots.length > 0
        ? `The session exposed recurring issues: ${allWeakSpots.join(', ')}.`
        : 'The session was coherent and stayed on target.',
  });
};

const blueprintSessionNode: GraphNode<InterviewGraphStateAnnotation> = async (state) => {
  if (state.questionPlan.length > 0) {
    return {
      sessionMetadata: {
        ...state.sessionMetadata,
        status: 'blueprinting',
      },
    };
  }

  const adaptationProfile = await loadInterviewAdaptationProfile();
  const questionPlan = buildInitialQuestionPlan(state, adaptationProfile);

  return {
    sessionMetadata: {
      ...state.sessionMetadata,
      status: 'blueprinting',
    },
    adaptiveSessionPlan: adaptationProfile,
    questionPlan,
    currentQuestionIndex: 0,
    interviewCompleted: false,
  };
};

const generateNextQuestionNode: GraphNode<InterviewGraphStateAnnotation> = (state) => {
  if (state.interviewCompleted) {
    return {};
  }

  const normalizedAnswer = state.latestAnswerText.trim();
  const awaitingAnswer = state.awaitingAnswer;
  const hasFreshAnswer = normalizedAnswer.length > 0 && awaitingAnswer && state.latestDecision === null;

  if (hasFreshAnswer) {
    return {};
  }

  const nextIndex = state.currentQuestion ? state.currentQuestionIndex + 1 : 0;
  const shouldFollowUp = state.latestDecision === 'follow_up';
  const nextQuestion = shouldFollowUp
    ? buildFollowUpQuestion(state, nextIndex)
    : buildAdvanceQuestion(state, nextIndex);

  const nextPlan = [...state.questionPlan];
  if (shouldFollowUp) {
    nextPlan.splice(nextIndex, 0, nextQuestion);
  } else if (nextPlan[nextIndex]) {
    nextPlan[nextIndex] = nextQuestion;
  } else {
    nextPlan.push(nextQuestion);
  }

  const askedQuestion = askQuestion(nextQuestion);

  return {
    questionPlan: nextPlan,
    currentQuestion: askedQuestion,
    currentQuestionIndex: nextIndex,
    questions: [askedQuestion],
    awaitingAnswer: true,
    latestAnswerText: '',
    latestEvaluation: null,
    latestDecision: null,
    sessionMetadata: {
      ...state.sessionMetadata,
      status: 'awaiting_answer',
    },
  };
};

const evaluateAnswerSilentlyNode: GraphNode<InterviewGraphStateAnnotation> = (state) => {
  const normalizedAnswer = state.latestAnswerText.trim();

  if (!normalizedAnswer || !state.currentQuestion) {
    return {};
  }

  const silentScore = scoreAnswer(state, normalizedAnswer);
  const answerTurn: InterviewAnswerTurn = {
    id: silentScore.answerId,
    questionId: silentScore.questionId,
    transcript: normalizedAnswer,
    evaluation: {
      score: silentScore.score,
      fillerWordCounts: silentScore.fillerWordCounts,
      weakSpotTags: silentScore.weakSpotTags,
      conciseFeedback: silentScore.conciseFeedback,
      followUpRecommended: silentScore.followUpRecommended,
      confidence: silentScore.confidence,
    },
    answeredAt: nowIso(),
    endedByUser: false,
  };

  return {
    answers: [answerTurn],
    silentScores: [silentScore],
    latestEvaluation: silentScore,
    awaitingAnswer: false,
    sessionMetadata: {
      ...state.sessionMetadata,
      status: 'in_progress',
    },
  };
};

const decideFollowUpAdvanceEndNode: GraphNode<InterviewGraphStateAnnotation> = (state) => {
  const normalizedAnswer = state.latestAnswerText.trim();

  if (!normalizedAnswer || !state.currentQuestion) {
    return {};
  }

  if (isDoneSignal(normalizedAnswer)) {
    return {
      latestDecision: 'end',
      interviewCompleted: true,
      awaitingAnswer: false,
    };
  }

  const reachedEndOfPlan = state.currentQuestionIndex + 1 >= state.questionPlan.length;
  const strongEnoughForFollowUp =
    Boolean(state.latestEvaluation?.followUpRecommended) &&
    (state.latestEvaluation?.confidence ?? 0) >= 0.6;

  return {
    latestDecision: reachedEndOfPlan
      ? 'end'
      : strongEnoughForFollowUp
        ? 'follow_up'
        : 'advance',
    interviewCompleted: reachedEndOfPlan,
    awaitingAnswer: false,
  };
};

const finalizeSessionSummaryNode: GraphNode<InterviewGraphStateAnnotation> = (state) => {
  const summary = buildSummary(state);

  return {
    sessionMetadata: {
      ...state.sessionMetadata,
      status: 'completed',
      completedAt: summary.completedAt,
    },
    interviewCompleted: true,
    sessionSummary: summary,
    awaitingAnswer: false,
    latestDecision: null,
    latestEvaluation: null,
    latestAnswerText: '',
  };
};

const routeAfterQuestion: ConditionalEdgeRouter<
  InterviewGraphStateAnnotation,
  InterviewGraphContext,
  InterviewGraphNodeName
> = (state) => {
  if (state.interviewCompleted) {
    return END;
  }

  if (
    state.latestAnswerText.trim().length > 0 &&
    state.awaitingAnswer &&
    isDoneSignal(state.latestAnswerText)
  ) {
    return 'finalizeSessionSummary';
  }

  if (state.latestAnswerText.trim().length > 0 && state.awaitingAnswer && state.latestDecision === null) {
    return 'evaluateAnswerSilently';
  }

  return END;
};

const routeAfterDecision: ConditionalEdgeRouter<
  InterviewGraphStateAnnotation,
  InterviewGraphContext,
  InterviewGraphNodeName
> = (state) => {
  if (state.interviewCompleted || state.latestDecision === 'end') {
    return 'finalizeSessionSummary';
  }

  return 'generateNextQuestion';
};

export const interviewGraphBuilder = new StateGraph(interviewStateAnnotation)
  .addNode('blueprintSession', blueprintSessionNode)
  .addNode('generateNextQuestion', generateNextQuestionNode)
  .addNode('evaluateAnswerSilently', evaluateAnswerSilentlyNode)
  .addNode('decideFollowUpAdvanceEnd', decideFollowUpAdvanceEndNode)
  .addNode('finalizeSessionSummary', finalizeSessionSummaryNode)
  .addEdge(START, 'blueprintSession')
  .addEdge('blueprintSession', 'generateNextQuestion')
  .addConditionalEdges('generateNextQuestion', routeAfterQuestion, [
    'evaluateAnswerSilently',
    'finalizeSessionSummary',
    END,
  ])
  .addEdge('evaluateAnswerSilently', 'decideFollowUpAdvanceEnd')
  .addConditionalEdges('decideFollowUpAdvanceEnd', routeAfterDecision, [
    'generateNextQuestion',
    'finalizeSessionSummary',
  ])
  .addEdge('finalizeSessionSummary', END);

export const interviewGraph = interviewGraphBuilder.compile({
  name: 'interview-orchestration-graph',
});

export const buildInterviewGraph = () => interviewGraphBuilder.compile({
  name: 'interview-orchestration-graph',
});

export type InterviewGraphState = InterviewGraphStateValue;
