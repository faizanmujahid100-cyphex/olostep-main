import { Radar as Scope } from "lucide-react";
import { Radar } from "../radar";
import LoginForm from "./login-form";
import "./login.css";
export default function LoginScreen({ signup = false }: { signup?: boolean }) {
  return (
    <div className="shell loginShell">
      <section className="loginCard">
        <div className="loginArt">
          <div className="flex items-center gap-2 text-xl font-semibold">
            <Scope size={27} />
            Cyphex Scout
          </div>
          <Radar />
          <div className="relative">
            <h2>Business research</h2>
            <p>
              Discover leads, review evidence and draft proposals in one
              workspace.
            </p>
          </div>
        </div>
        <div className="loginFields">
          <h1>{signup ? "Create your account" : "Welcome back"}</h1>
          <p>
            {signup
              ? "Start a private workspace for your leads and proposals."
              : "Sign in to your Scout workspace."}
          </p>
          <LoginForm signup={signup} />
          <p className="mt-5 text-center text-sm">
            {signup ? "Already have an account? " : "New to Scout? "}
            <a
              className="font-semibold text-emerald-700"
              href={signup ? "/login" : "/signup"}
            >
              {signup ? "Sign in" : "Sign up"}
            </a>
          </p>
        </div>
      </section>
    </div>
  );
}
