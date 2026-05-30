export function hasSupabaseServerConfig(): boolean {
  return Boolean(process.env.SUPABASE_URL?.trim() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());
}

export function getSupabaseAudioBucketName(): string {
  return process.env.SUPABASE_AUDIO_BUCKET?.trim() || 'assets';
}
