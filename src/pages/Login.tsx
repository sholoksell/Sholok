import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { useAppDispatch } from "@/store/hooks";
import { setCredentials } from "@/store/slices/authSlice";
import { authService } from "@/services/auth.service";
import { useLanguage } from "@/contexts/LanguageContext";

const BRAND = "#5D0096";

const Login = () => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { language } = useLanguage();
  const isBn = language === "BN";

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await authService.login({ email, password });
      dispatch(setCredentials({ token: res.token, user: res.user }));
      toast.success(isBn ? "সফলভাবে সাইন ইন হয়েছে" : "Signed in successfully");
      navigate("/home", { replace: true });
    } catch {
      setError(
        isBn
          ? "ইমেইল বা পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।"
          : "Invalid email or password. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const inputClass =
    "flex h-11 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:opacity-50 pl-10";

  return (
    <div className="min-h-screen grid grid-cols-1 md:grid-cols-2">
      {/* Left — Branding */}
      <div
        className="hidden md:flex flex-col justify-center items-center p-12 relative overflow-hidden"
        style={{ background: "linear-gradient(135deg, #5D0096 0%, #9B30FF 100%)" }}
      >
        <div className="absolute inset-0 opacity-10"
          style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "32px 32px" }}
        />
        <div className="relative max-w-sm text-center space-y-6 text-white">
          <div
            className="w-20 h-20 rounded-2xl mx-auto flex items-center justify-center font-black text-4xl shadow-2xl"
            style={{ background: "rgba(255,255,255,0.15)", backdropFilter: "blur(8px)", border: "1.5px solid rgba(255,255,255,0.3)" }}
          >
            S
          </div>
          <h1 className="text-3xl font-black tracking-tight">SHOLOK</h1>
          <p className="text-white/80 text-base leading-relaxed">
            {isBn
              ? "বাংলাদেশের সবচেয়ে বড় ডিজিটাল পোর্টাল। খবর, শপিং, ব্লগ এবং আরও অনেক কিছু।"
              : "Bangladesh's all-in-one digital portal. News, shopping, blog and much more."}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-2">
            {["শপিং", "খবর", "ব্লগ", "চাকরি", "আবহাওয়া"].map(tag => (
              <span key={tag} className="px-3 py-1 rounded-full text-xs font-semibold"
                style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.25)" }}>
                {tag}
              </span>
            ))}
          </div>
        </div>
        <div className="absolute -bottom-16 -right-16 w-64 h-64 rounded-full" style={{ background: "rgba(255,255,255,0.06)" }} />
        <div className="absolute -top-10 -left-10 w-48 h-48 rounded-full" style={{ background: "rgba(255,255,255,0.05)" }} />
      </div>

      {/* Right — Login Form */}
      <div className="flex items-center justify-center p-6 bg-background">
        <div className="w-full max-w-sm space-y-7">

          {/* Mobile logo */}
          <div className="flex flex-col items-center gap-3 md:hidden">
            <div className="w-14 h-14 rounded-xl flex items-center justify-center font-black text-2xl text-white shadow-lg"
              style={{ backgroundColor: BRAND }}>
              S
            </div>
            <span className="text-xl font-black tracking-tight" style={{ color: BRAND }}>SHOLOK</span>
          </div>

          <div>
            <h2 className="text-2xl font-bold text-foreground">
              {isBn ? "সাইন ইন করুন" : "Sign in"}
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">
              {isBn ? "আপনার অ্যাকাউন্টে লগ ইন করুন" : "Welcome back — sign in to your account"}
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">

            {/* Email */}
            <div className="space-y-1.5">
              <label className="text-sm font-medium" htmlFor="email">
                {isBn ? "ইমেইল" : "Email"}
              </label>
              <div className="relative">
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className={inputClass}
                  placeholder={isBn ? "আপনার ইমেইল" : "you@example.com"}
                  autoComplete="email"
                  required
                />
                <Mail className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
              </div>
            </div>

            {/* Password */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium" htmlFor="password">
                  {isBn ? "পাসওয়ার্ড" : "Password"}
                </label>
                <Link to="/register" className="text-xs font-medium hover:underline" style={{ color: BRAND }}>
                  {isBn ? "পাসওয়ার্ড ভুলেছেন?" : "Forgot password?"}
                </Link>
              </div>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  className={inputClass + " pr-10"}
                  placeholder={isBn ? "আপনার পাসওয়ার্ড" : "••••••••"}
                  autoComplete="current-password"
                  required
                />
                <Lock className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-3 text-muted-foreground hover:text-foreground transition-colors"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
            </div>

            {/* Error message */}
            {error && (
              <p className="text-sm text-red-500 bg-red-50 dark:bg-red-950/20 px-3 py-2 rounded-lg border border-red-200 dark:border-red-800">
                {error}
              </p>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 rounded-lg text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:opacity-60 flex items-center justify-center gap-2"
              style={{ backgroundColor: BRAND }}
            >
              {loading ? (
                <>
                  <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                  {isBn ? "সাইন ইন হচ্ছে..." : "Signing in..."}
                </>
              ) : (
                isBn ? "সাইন ইন করুন" : "Sign in"
              )}
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3">
            <div className="flex-1 h-px bg-border" />
            <span className="text-xs text-muted-foreground">
              {isBn ? "অথবা" : "or"}
            </span>
            <div className="flex-1 h-px bg-border" />
          </div>

          {/* Footer links */}
          <div className="text-center space-y-3">
            <p className="text-sm text-muted-foreground">
              {isBn ? "অ্যাকাউন্ট নেই?" : "Don't have an account?"}{" "}
              <Link to="/register" className="font-semibold hover:underline" style={{ color: BRAND }}>
                {isBn ? "নিবন্ধন করুন" : "Create account"}
              </Link>
            </p>
            <div className="flex items-center justify-center gap-4 text-xs text-muted-foreground">
              <Link to="/register" className="hover:text-foreground hover:underline transition-colors">
                {isBn ? "আইডি খুঁজুন" : "Find ID"}
              </Link>
              <span className="text-border">|</span>
              <Link to="/home" className="hover:text-foreground hover:underline transition-colors">
                {isBn ? "হোমে ফিরুন" : "Back to home"}
              </Link>
            </div>
          </div>

        </div>
      </div>
    </div>
  );
};

export default Login;
