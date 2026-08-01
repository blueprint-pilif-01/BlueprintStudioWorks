import { useState } from "react";
import { motion } from "framer-motion";
import { Link, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { BlueprintBrand } from "@/components/ui/blueprint-brand";

const MIN_LENGTH = 10;

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (password !== confirm) {
      setError("Parolele nu se potrivesc.");
      return;
    }
    if (password.length < MIN_LENGTH) {
      setError(`Parola trebuie să aibă minim ${MIN_LENGTH} caractere.`);
      return;
    }
    setLoading(true);
    try {
      await api("/api/auth/reset-password", { method: "POST", body: { token, password } });
      setDone(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Resetarea a eșuat.");
    } finally {
      setLoading(false);
    }
  }

  if (!token) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="rounded-2xl bg-white/70 backdrop-blur-xl p-8 text-center max-w-md">
          <p className="text-muted">Link de resetare invalid sau lipsă.</p>
          <Link to="/forgot-password" className="inline-block mt-4 text-primary-600 hover:underline">
            Cere un link nou
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-foreground/5 via-background to-primary-500/5">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl bg-white/70 backdrop-blur-xl p-8 shadow-2xl border border-white/55"
      >
        <BlueprintBrand as="h1" className="mb-2" textClassName="text-2xl" logoClassName="h-8" />

        {done ? (
          <>
            <p className="text-foreground font-semibold mb-2">Parolă actualizată ✓</p>
            <p className="text-muted text-sm mb-6">
              Acum te poți autentifica cu noua parolă.
            </p>
            <div className="flex gap-3">
              <Link to="/login" className="flex-1">
                <Button variant="primary" className="w-full">Autentificare client</Button>
              </Link>
            </div>
          </>
        ) : (
          <>
            <p className="text-muted mb-6">Setează o parolă nouă pentru contul tău.</p>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="password">Parolă nouă</Label>
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••"
                  required
                  minLength={MIN_LENGTH}
                  autoComplete="new-password"
                  className="mt-1"
                />
                <p className="mt-1 text-xs text-muted">
                  Minim {MIN_LENGTH} caractere. Parolele apărute în breach-uri cunoscute sunt respinse.
                </p>
              </div>
              <div>
                <Label htmlFor="confirm">Confirmă parola</Label>
                <Input
                  id="confirm"
                  type="password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                  placeholder="••••••••••"
                  required
                  minLength={MIN_LENGTH}
                  autoComplete="new-password"
                  className="mt-1"
                />
              </div>
              {error && <p className="text-sm text-red-600">{error}</p>}
              <Button type="submit" variant="primary" className="w-full" disabled={loading}>
                {loading ? "Se salvează…" : "Schimbă parola"}
              </Button>
            </form>
          </>
        )}
      </motion.div>
    </div>
  );
}
