import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/contexts/auth-context";
import {
  dashPage,
  dashPanel,
  dashKicker,
  dashTitle,
  dashSubtitle,
  dashInput,
  dashButtonPrimary,
} from "@/components/dashboard/dashboard-ui";

const MIN_LENGTH = 10;

export function AccountSecurityPage() {
  const { user } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess(false);
    if (next !== confirm) {
      setError("Parolele noi nu se potrivesc.");
      return;
    }
    if (next.length < MIN_LENGTH) {
      setError(`Parola nouă trebuie să aibă minim ${MIN_LENGTH} caractere.`);
      return;
    }
    if (next === current) {
      setError("Parola nouă trebuie să fie diferită de cea curentă.");
      return;
    }
    setLoading(true);
    try {
      await api("/api/auth/change-password", {
        method: "POST",
        body: { currentPassword: current, newPassword: next },
      });
      setSuccess(true);
      setCurrent("");
      setNext("");
      setConfirm("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Schimbarea parolei a eșuat.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className={dashPage}>
      <header className="space-y-2">
        <p className={dashKicker}>Securitate</p>
        <h1 className={dashTitle}>Cont &amp; parolă</h1>
        <p className={dashSubtitle}>
          Schimbă parola pentru <strong>{user?.email}</strong>. Recomandăm o parolă unică,
          folosită doar aici.
        </p>
      </header>

      <div className={`${dashPanel} max-w-lg`}>
        <div className="mb-4 flex items-center gap-2 text-[#07101f] dark:text-white">
          <ShieldCheck className="h-5 w-5 text-primary-600 dark:text-primary-400" />
          <h2 className="text-base font-semibold">Schimbă parola</h2>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="current" className="mb-1 block text-sm font-medium text-[#0f1730] dark:text-gray-200">
              Parola curentă
            </label>
            <input
              id="current"
              type="password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              required
              autoComplete="current-password"
              className={dashInput}
            />
          </div>
          <div>
            <label htmlFor="next" className="mb-1 block text-sm font-medium text-[#0f1730] dark:text-gray-200">
              Parolă nouă
            </label>
            <input
              id="next"
              type="password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              required
              minLength={MIN_LENGTH}
              autoComplete="new-password"
              className={dashInput}
            />
            <p className="mt-1 text-xs text-[#4b5567] dark:text-gray-400">
              Minim {MIN_LENGTH} caractere. Parolele apărute în breach-uri cunoscute sunt respinse automat.
            </p>
          </div>
          <div>
            <label htmlFor="confirm" className="mb-1 block text-sm font-medium text-[#0f1730] dark:text-gray-200">
              Confirmă parola nouă
            </label>
            <input
              id="confirm"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              minLength={MIN_LENGTH}
              autoComplete="new-password"
              className={dashInput}
            />
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}
          {success && (
            <p className="text-sm text-green-600 dark:text-green-400">
              Parola a fost schimbată. Ți-am trimis și o confirmare pe email.
            </p>
          )}

          <button type="submit" disabled={loading} className={`${dashButtonPrimary} w-full disabled:opacity-60`}>
            {loading ? "Se salvează…" : "Schimbă parola"}
          </button>
        </form>
      </div>
    </div>
  );
}
