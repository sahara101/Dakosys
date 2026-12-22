"use client";

import { Suspense, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, Input, Spinner } from "@nextui-org/react";
import { useAuth } from "@/components/auth/AuthProvider";
import { ApiError, api, isLoginPath, safeNextPath } from "@/lib/api";

function FullScreenSpinner() {
  return (
    <div className="min-h-[80vh] flex items-center justify-center">
      <Spinner color="secondary" />
    </div>
  );
}

function LoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { me, loading, error, refresh } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [redirectingToSso, setRedirectingToSso] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);

  const requestedNext = safeNextPath(searchParams.get("next"));
  const next = requestedNext && !isLoginPath(requestedNext) ? requestedNext : null;
  const errorParam = searchParams.get("error");
  const authenticated = !!me?.authenticated;

  useEffect(() => {
    if (authenticated) {
      router.replace(next || "/");
    }
  }, [authenticated, next, router]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = username.trim();
    if (!name || !password) {
      setFormError("Enter your username and password.");
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await api.login(name, password);
      const result = await refresh();
      if (!result?.authenticated) {
        setFormError("Signed in, but no session was established. Check that cookies are allowed and that secure_cookie matches how the dashboard is served.");
      }
    } catch (err) {
      setFormError(err instanceof ApiError && err.detail ? err.detail : "Sign in failed. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSso = () => {
    setRedirectingToSso(true);
    window.location.href = api.oidcLoginUrl(next);
  };

  if ((loading && !me) || authenticated) {
    return <FullScreenSpinner />;
  }

  const methods = me?.methods;
  const oidc = methods?.oidc ?? null;
  const localEnabled = !!methods?.local;
  const message = formError ?? errorParam;

  return (
    <div className="min-h-[80vh] flex items-center justify-center">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-violet-600 to-indigo-600 flex items-center justify-center text-white font-bold text-lg mb-3">
            D
          </div>
          <h1 className="text-2xl font-bold text-white">DAKOSYS</h1>
          <p className="text-zinc-500 text-sm mt-1">Sign in to the dashboard</p>
        </div>

        <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-6 space-y-5">
          {message && (
            <div role="alert" className="bg-red-950/40 border border-red-800 rounded-lg p-3 text-sm text-red-400">
              {message}
            </div>
          )}

          {!me ? (
            <div className="space-y-3 text-center">
              <p className="text-zinc-400 text-sm">Unable to reach the DAKOSYS server.</p>
              {error && <p className="text-zinc-600 text-xs break-words">{error}</p>}
              <Button
                size="sm"
                variant="bordered"
                isLoading={retrying}
                onPress={() => {
                  setRetrying(true);
                  void refresh().finally(() => setRetrying(false));
                }}
              >
                Retry
              </Button>
            </div>
          ) : (
            <>
              {localEnabled && (
                <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                  <Input
                    label="Username"
                    autoComplete="username"
                    autoFocus
                    value={username}
                    onValueChange={setUsername}
                    isDisabled={submitting || redirectingToSso}
                    classNames={{ input: "text-white", inputWrapper: "bg-zinc-800 border-zinc-700", label: "text-zinc-400" }}
                  />
                  <Input
                    label="Password"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onValueChange={setPassword}
                    isDisabled={submitting || redirectingToSso}
                    classNames={{ input: "text-white", inputWrapper: "bg-zinc-800 border-zinc-700", label: "text-zinc-400" }}
                  />
                  <Button
                    type="submit"
                    color="secondary"
                    fullWidth
                    isLoading={submitting}
                    isDisabled={redirectingToSso}
                    className="bg-violet-600 text-white font-medium"
                  >
                    Sign in
                  </Button>
                </form>
              )}

              {localEnabled && oidc && (
                <div className="flex items-center gap-3">
                  <div className="h-px flex-1 bg-zinc-800" />
                  <span className="text-zinc-600 text-xs uppercase tracking-wide">or</span>
                  <div className="h-px flex-1 bg-zinc-800" />
                </div>
              )}

              {oidc && (
                <Button
                  fullWidth
                  variant={localEnabled ? "bordered" : "solid"}
                  color={localEnabled ? "default" : "secondary"}
                  isLoading={redirectingToSso}
                  isDisabled={submitting}
                  onPress={handleSso}
                  className={localEnabled ? "border-zinc-700 text-zinc-200" : "bg-violet-600 text-white font-medium"}
                >
                  Sign in with {oidc.name}
                </Button>
              )}

              {!localEnabled && !oidc && (
                <p className="text-zinc-400 text-sm text-center">No sign-in method is configured.</p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<FullScreenSpinner />}>
      <LoginContent />
    </Suspense>
  );
}
