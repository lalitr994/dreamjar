export interface Env {
  AI: Ai;
  ALLOWED_ORIGINS: string;
  PROVIDERS_STT: string;
  PROVIDERS_STORY: string;
  PROVIDERS_IMAGE: string;
  SUPABASE_URL: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  SUPABASE_JWT_SECRET?: string;
  GROQ_API_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  POLLINATIONS_TOKEN?: string;
  GROQ_STORY_MODEL?: string;
  CF_STORY_MODEL?: string;
  CF_IMAGE_MODEL?: string;
  CF_IMAGE2_MODEL?: string;
}
