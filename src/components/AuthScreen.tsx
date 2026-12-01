import React, { useState } from 'react';
import { Sparkles, Layers, ShieldCheck, AlertTriangle } from 'lucide-react';
import { GeminiSparkle } from './GeminiSparkle';
import { isFirebaseConfigured, signInWithGoogle } from '../lib/firebase';

export function AuthScreen() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#131314] text-[#E3E3E3] flex items-center justify-center p-6 relative overflow-hidden">
      <div className="absolute -top-40 -left-40 w-96 h-96 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-40 -right-40 w-96 h-96 bg-purple-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-md w-full bg-[#1E1F20] border border-[#333537] rounded-3xl p-8 shadow-2xl relative z-10">
        <div className="flex items-center gap-3 mb-6">
          <GeminiSparkle className="w-9 h-9" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-white">
              Gemini <span className="text-[#8AB4F8] font-normal">+ Whisk</span>
            </h1>
            <p className="text-xs text-zinc-400">Multimodal Chat &amp; Image Remix Studio</p>
          </div>
        </div>

        <h2 className="text-3xl font-semibold mb-3 leading-tight">
          <span className="gemini-gradient-text">Imagine, remix,</span>
          <br />
          and create with Gemini.
        </h2>
        <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
          Sign in with your Google account to access Gemini Chat and the Whisk Studio
          (Subject, Scene &amp; Style remixing).
        </p>

        <div className="grid grid-cols-2 gap-3 mb-6 text-xs">
          <div className="bg-[#131314] border border-[#333537] rounded-2xl p-3 flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-[#8AB4F8] shrink-0 mt-0.5" />
            <div>
              <div className="font-medium text-zinc-200">Gemini Chat</div>
              <div className="text-zinc-500">Chat &amp; image gen</div>
            </div>
          </div>
          <div className="bg-[#131314] border border-[#333537] rounded-2xl p-3 flex items-start gap-2.5">
            <Layers className="w-4 h-4 text-[#C58AF9] shrink-0 mt-0.5" />
            <div>
              <div className="font-medium text-zinc-200">Whisk Studio</div>
              <div className="text-zinc-500">Subject • Scene • Style</div>
            </div>
          </div>
        </div>

        {!isFirebaseConfigured && (
          <div className="mb-5 p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs flex gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
            <div>
              <p className="font-semibold mb-1">Firebase Config Missing</p>
              <p className="text-amber-200/80">
                Add your <code>VITE_FIREBASE_*</code> environment variables / GitHub
                Secrets before building.
              </p>
            </div>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-red-300 text-xs">
            {error}
          </div>
        )}

        <button
          onClick={handleGoogleLogin}
          disabled={loading || !isFirebaseConfigured}
          className="w-full py-3.5 px-5 rounded-full bg-white text-zinc-900 font-medium text-sm flex items-center justify-center gap-3 hover:bg-zinc-100 active:scale-[0.99] transition disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          {loading ? 'Signing in...' : 'Continue with Google'}
        </button>

        <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-zinc-500">
          <ShieldCheck className="w-3.5 h-3.5" />
          Secured by Firebase Authentication
        </div>

        <div className="mt-2 text-center text-[11px] text-zinc-400 tracking-wide">
          Created by <span className="font-semibold gemini-gradient-text">NAHIM</span>
        </div>
      </div>
    </div>
  );
}
