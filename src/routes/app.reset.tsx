import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { customerClient } from "@/lib/supabase";
import { changePassword, toUser, userStore } from "@/services/account";
import { C } from "@/components/app/kit";

export const Route = createFileRoute("/app/reset")({
  component: AppReset,
});

/** Must match "Email OTP Length" in Supabase (the same setting the sign-up code uses). */
const CODE_LEN = 8;
type Step = "email" | "code" | "password";

/**
 * Forgot password: we email an 8-digit code, the customer types it in, then chooses a new password.
 * Verifying the code signs them in, so the last step only has to set the password.
 */
function AppReset() {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState<string[]>(Array(CODE_LEN).fill(""));
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [wait, setWait] = useState(0);
  const refs = useRef<(HTMLInputElement | null)[]>([]);

  const cleanEmail = email.trim().toLowerCase();
  const code = digits.join("");

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  // Same reply for every address, so this screen never shows whether an account exists.
  const sendCode = async () => {
    setErr("");
    setBusy(true);
    const { error } = await customerClient().auth.resetPasswordForEmail(cleanEmail);
    setBusy(false);
    if (error) {
      setErr(
        /rate|seconds/i.test(error.message)
          ? "Please wait a moment before asking for another code."
          : "We couldn't send the code just now. Please try again.",
      );
      return false;
    }
    setWait(60);
    return true;
  };

  const type = (i: number, v: string) => {
    const clean = v.replace(/\D/g, "");
    if (clean.length > 1) {
      // Pasted the whole code.
      const next = clean.slice(0, CODE_LEN).split("");
      setDigits([...next, ...Array(CODE_LEN - next.length).fill("")]);
      refs.current[Math.min(CODE_LEN - 1, next.length)]?.focus();
      return;
    }
    setDigits((d) => d.map((x, n) => (n === i ? clean : x)));
    if (clean && i < CODE_LEN - 1) refs.current[i + 1]?.focus();
  };

  const onSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (step === "email") return void submitEmail();
    if (step === "code") return void submitCode();
    return void submitPassword();
  };

  const submitEmail = async () => {
    if (!cleanEmail.includes("@")) return setErr("Enter the email you signed up with.");
    if (await sendCode()) {
      setDigits(Array(CODE_LEN).fill(""));
      setStep("code");
    }
  };

  const submitCode = async () => {
    if (code.length !== CODE_LEN) return setErr(`Enter all ${CODE_LEN} digits.`);
    setBusy(true);
    setErr("");
    const { error } = await customerClient().auth.verifyOtp({
      email: cleanEmail,
      token: code,
      type: "recovery",
    });
    setBusy(false);
    if (error) return setErr("That code didn't match. Check the latest email and try again.");
    setStep("password");
  };

  const submitPassword = async () => {
    if (pw.length < 8) return setErr("Choose a password of at least 8 characters.");
    if (pw !== pw2) return setErr("The two passwords do not match.");
    setBusy(true);
    setErr("");
    try {
      await changePassword(pw);
      const { data } = await customerClient().auth.getUser();
      if (data.user) userStore.set(toUser(data.user));
      void navigate({ to: "/app", replace: true });
    } catch (x) {
      setErr(x instanceof Error ? x.message : "We could not change your password. Please try again.");
      setBusy(false);
    }
  };

  const goBack = () => {
    setErr("");
    if (step === "password") setStep("code");
    else if (step === "code") setStep("email");
    else void navigate({ to: "/app/signin", search: { mode: "in" }, replace: true });
  };

  const title = {
    email: (
      <>
        Forgot your <span style={{ color: C.goldText }}>password?</span>
      </>
    ),
    code: (
      <>
        Check your <span style={{ color: C.goldText }}>inbox.</span>
      </>
    ),
    password: (
      <>
        Choose a <span style={{ color: C.goldText }}>new password.</span>
      </>
    ),
  }[step];

  const intro = {
    email: "Enter the email you use for Boxed by Dweenie. We'll send you a code to reset your password.",
    code: `We sent your ${CODE_LEN}-digit code to ${cleanEmail}. It can take a minute to arrive.`,
    password: "Use at least 8 characters. You'll be signed in as soon as you save.",
  }[step];

  const cta = {
    email: busy ? "Sending…" : "Send code",
    code: busy ? "Checking…" : "Continue",
    password: busy ? "Saving…" : "Save new password",
  }[step];

  return (
    <form
      onSubmit={onSubmit}
      className="a-top-pattern"
      style={{
        minHeight: "100dvh",
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        padding: "calc(env(safe-area-inset-top,0px) + 28px) 22px 28px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <button
          type="button"
          aria-label="Back"
          onClick={goBack}
          style={{
            width: 44,
            height: 44,
            borderRadius: "50%",
            border: `1.5px solid ${C.line}`,
            background: "#FFFFFF",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            cursor: "pointer",
          }}
        >
          <svg className="a-ico" style={{ width: 20, height: 20 }} viewBox="0 0 24 24" aria-hidden="true">
            <path d="m15 5-7 7 7 7" />
          </svg>
        </button>
        <img src="/brand/logo-primary.svg" alt="Boxed by Dweenie" style={{ height: 24, width: "auto" }} />
        <span style={{ width: 44 }} />
      </div>

      <h1 className="a-dsp" style={{ fontSize: 38, marginTop: 26 }}>
        {title}
      </h1>
      <p style={{ fontSize: 14, lineHeight: 1.55, color: C.muted, margin: "10px 0 0" }}>{intro}</p>

      {step === "email" && (
        <div style={{ marginTop: 22 }}>
          <label htmlFor="rs-email" style={lab}>
            Email
          </label>
          <input
            id="rs-email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            style={inp}
          />
        </div>
      )}

      {step === "code" && (
        <>
          <div role="group" aria-label={`${CODE_LEN} digit code`} style={{ display: "flex", gap: 6, marginTop: 28 }}>
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => {
                  refs.current[i] = el;
                }}
                value={d}
                inputMode="numeric"
                autoComplete={i === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${i + 1}`}
                maxLength={CODE_LEN}
                onChange={(e) => type(i, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Backspace" && !d && i > 0) refs.current[i - 1]?.focus();
                }}
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 54,
                  borderRadius: 14,
                  background: "#FFFFFF",
                  border: `${d ? 1.5 : 2}px solid ${d ? C.line : C.nero}`,
                  textAlign: "center",
                  fontFamily: "'EB Garamond',Georgia,serif",
                  fontWeight: 500,
                  fontSize: 26,
                  color: C.nero,
                  outline: "none",
                }}
              />
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14, fontSize: 13, color: C.muted }}>
            <span>Didn&rsquo;t get it? Check spam.</span>
            {wait > 0 ? (
              <span>
                Resend in{" "}
                <strong style={{ color: C.nero, fontVariantNumeric: "tabular-nums" }}>0:{String(wait).padStart(2, "0")}</strong>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void sendCode()}
                style={{ border: 0, background: "none", fontWeight: 600, color: C.nero, textDecoration: "underline", cursor: "pointer", fontSize: 13, padding: 0 }}
              >
                Send a new code
              </button>
            )}
          </div>
        </>
      )}

      {step === "password" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 22 }}>
          <div>
            <label htmlFor="rs-pw" style={lab}>
              New password
            </label>
            <div style={{ position: "relative" }}>
              <input
                id="rs-pw"
                type={show ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={8}
                value={pw}
                onChange={(e) => setPw(e.target.value)}
                style={{ ...inp, paddingRight: 64 }}
              />
              <button
                type="button"
                onClick={() => setShow((s) => !s)}
                style={{ position: "absolute", right: 6, top: 6, height: 40, padding: "0 10px", border: 0, background: "none", fontSize: 13, fontWeight: 600, cursor: "pointer", color: C.nero }}
              >
                {show ? "Hide" : "Show"}
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="rs-pw2" style={lab}>
              Type it again
            </label>
            <input
              id="rs-pw2"
              type={show ? "text" : "password"}
              autoComplete="new-password"
              required
              minLength={8}
              value={pw2}
              onChange={(e) => setPw2(e.target.value)}
              style={inp}
            />
          </div>
        </div>
      )}

      {err && (
        <p role="alert" style={{ fontSize: 13, color: C.oxblood, fontWeight: 600, marginTop: 14 }}>
          {err}
        </p>
      )}
      <div style={{ flex: 1, minHeight: 24 }} />
      <button type="submit" className="a-abtn a-lg a-ink" disabled={busy} style={{ opacity: busy ? 0.6 : 1, width: "100%" }}>
        {cta}
      </button>
      {step === "email" && (
        <div style={{ textAlign: "center", fontSize: 13, color: C.muted, marginTop: 14 }}>
          Remembered it?{" "}
          <Link to="/app/signin" search={{ mode: "in" }} style={{ fontWeight: 600, color: C.nero, textDecoration: "underline" }}>
            Sign in
          </Link>
        </div>
      )}
    </form>
  );
}

const lab = { display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 } as const;
const inp = {
  width: "100%",
  boxSizing: "border-box",
  height: 52,
  border: `1.5px solid ${C.line}`,
  borderRadius: 14,
  background: "#FFFFFF",
  padding: "0 14px",
  font: "400 15px 'Parkinsans','Segoe UI',system-ui,sans-serif",
  color: C.nero,
} as const;
