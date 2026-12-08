"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { authClient } from "@/lib/auth-client";
import { authFormSchema, signUpSchema } from "@/types/auth";
import type { AuthFormValues } from "@/types/auth";

type AuthScreenProps = {
  onAuthenticated: () => Promise<void>;
  sessionError?: string;
};

export default function AuthScreen({ onAuthenticated, sessionError }: AuthScreenProps) {
  const [isSigningUp, setIsSigningUp] = useState(false);
  const [formError, setFormError] = useState(sessionError ?? "");
  const form = useForm<AuthFormValues>({
    resolver: zodResolver(authFormSchema),
    defaultValues: { name: "", email: "", password: "" },
  });

  async function submit(values: AuthFormValues) {
    setFormError("");
    try {
      if (isSigningUp) {
        const parsed = signUpSchema.safeParse(values);
        if (!parsed.success) {
          form.setError("name", {
            type: "manual",
            message: parsed.error.issues[0]?.message ?? "Nama tidak valid.",
          });
          return;
        }

        const result = await authClient.signUp.email(parsed.data);
        if (result.error) {
          setFormError(result.error.message ?? "Pendaftaran gagal. Coba lagi.");
          return;
        }
      } else {
        const result = await authClient.signIn.email({
          email: values.email,
          password: values.password,
        });
        if (result.error) {
          setFormError(result.error.message ?? "Email atau kata sandi tidak valid.");
          return;
        }
      }

      await onAuthenticated();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Autentikasi gagal. Coba lagi.");
    }
  }

  function changeMode() {
    setFormError("");
    form.clearErrors();
    setIsSigningUp((current) => !current);
  }

  return (
    <main className="auth-screen">
      <section aria-labelledby="auth-title" className="auth-panel">
        <a className="brand auth-brand" href="#dashboard" aria-label="Ruang home">
          <span className="brand-mark" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </span>
          <span>Ruang</span>
        </a>
        <h1 id="auth-title">{isSigningUp ? "Buat akun Ruang" : "Masuk ke Ruang"}</h1>
        <p className="auth-intro">
          {isSigningUp
            ? "Mulai ruang kerja Anda. Tugas hanya dapat dilihat oleh akun Anda."
            : "Masuk untuk melihat dan mengelola tugas di ruang kerja Anda."}
        </p>

        <form className="auth-form" onSubmit={form.handleSubmit(submit)}>
          {isSigningUp && (
            <label className="auth-field">
              <span>Nama</span>
              <input
                autoComplete="name"
                aria-invalid={Boolean(form.formState.errors.name)}
                {...form.register("name")}
              />
              {form.formState.errors.name && (
                <small className="auth-field-error">{form.formState.errors.name.message}</small>
              )}
            </label>
          )}
          <label className="auth-field">
            <span>Email</span>
            <input
              autoComplete="email"
              aria-invalid={Boolean(form.formState.errors.email)}
              type="email"
              {...form.register("email")}
            />
            {form.formState.errors.email && (
              <small className="auth-field-error">{form.formState.errors.email.message}</small>
            )}
          </label>
          <label className="auth-field">
            <span>Kata sandi</span>
            <input
              autoComplete={isSigningUp ? "new-password" : "current-password"}
              aria-invalid={Boolean(form.formState.errors.password)}
              type="password"
              {...form.register("password")}
            />
            {form.formState.errors.password && (
              <small className="auth-field-error">{form.formState.errors.password.message}</small>
            )}
          </label>

          {formError && <p className="auth-alert" role="alert">{formError}</p>}

          <button className="button-primary auth-submit" disabled={form.formState.isSubmitting} type="submit">
            {form.formState.isSubmitting
              ? "Memproses..."
              : isSigningUp
                ? "Buat akun"
                : "Masuk"}
          </button>
        </form>

        <p className="auth-switch">
          {isSigningUp ? "Sudah punya akun?" : "Belum punya akun?"}{" "}
          <button onClick={changeMode} type="button">
            {isSigningUp ? "Masuk" : "Daftar"}
          </button>
        </p>
      </section>
    </main>
  );
}
