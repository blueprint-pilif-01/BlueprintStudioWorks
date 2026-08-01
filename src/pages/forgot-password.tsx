import { useState } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api } from "@/lib/api";
import { BlueprintBrand } from "@/components/ui/blueprint-brand";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!email) return;
    setLoading(true);
    try {
      // The API always returns ok to avoid leaking which emails exist.
      await api("/api/auth/forgot-password", { method: "POST", body: { email } });
    } catch {
      // Ignore — we intentionally show the same message either way.
    } finally {
      setLoading(false);
      setSent(true);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-foreground/5 via-background to-primary-500/5">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md rounded-2xl bg-white/70 backdrop-blur-xl p-8 shadow-2xl border border-white/55"
      >
        <BlueprintBrand as="h1" className="mb-2" textClassName="text-2xl" logoClassName="h-8" />

        {sent ? (
          <>
            <p className="text-foreground font-semibold mb-2">Verifică-ți emailul</p>
            <p className="text-muted text-sm">
              Dacă există un cont cu adresa <strong>{email}</strong>, ți-am trimis un link
              de resetare. Linkul expiră în 60 de minute.
            </p>
            <Link to="/login" className="inline-block mt-6 text-primary-600 hover:underline text-sm">
              ← Înapoi la autentificare
            </Link>
          </>
        ) : (
          <>
            <p className="text-muted mb-6">Îți trimitem un link de resetare a parolei pe email.</p>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  required
                  autoComplete="email"
                  className="mt-1"
                />
              </div>
              <Button type="submit" variant="primary" className="w-full" disabled={loading}>
                {loading ? "Se trimite…" : "Trimite link de resetare"}
              </Button>
            </form>
            <Link to="/login" className="inline-block mt-5 text-sm text-primary-600 hover:underline">
              Înapoi la autentificare
            </Link>
          </>
        )}
      </motion.div>
    </div>
  );
}
