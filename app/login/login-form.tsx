"use client";
import { useActionState, useState } from "react";
import { ArrowRight, Eye, EyeOff } from "lucide-react";
import { signIn, signUp } from "../actions";
import { Button } from "../ui/button";
export default function LoginForm({ signup }: { signup: boolean }) {
  const [error, action, pending] = useActionState(signup ? signUp : signIn, "");
  const [visible, show] = useState(false);
  return (
    <form action={action} className="stack mt-7">
      <label>
        Username
        <input
          autoComplete="username"
          name="username"
          required
          maxLength={64}
          placeholder={signup ? "Choose a username" : "Username"}
        />
      </label>
      <div>
        <label htmlFor="password">Password</label>
        <div className="relative">
          <input
            id="password"
            name="password"
            type={visible ? "text" : "password"}
            minLength={signup ? 12 : 1}
            autoComplete={signup ? "new-password" : "current-password"}
            placeholder={
              signup ? "At least 12 characters" : "Enter your password"
            }
            required
            maxLength={128}
          />
          <button
            className="absolute right-0 top-0 h-full px-3"
            type="button"
            aria-label={visible ? "Hide password" : "Show password"}
            onClick={() => show(!visible)}
          >
            {visible ? <EyeOff size={17} /> : <Eye size={17} />}
          </button>
        </div>
      </div>
      {signup && (
        <label>
          Confirm password
          <input
            type="password"
            name="confirm"
            autoComplete="new-password"
            required
            maxLength={128}
          />
        </label>
      )}
      {error && (
        <div role="alert" className="alert">
          {error}
        </div>
      )}
      <Button disabled={pending}>
        {signup
          ? pending
            ? "Creating account..."
            : "Create account"
          : pending
            ? "Signing in..."
            : "Sign in"}
        <ArrowRight />
      </Button>
    </form>
  );
}
