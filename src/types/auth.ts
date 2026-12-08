import { z } from "zod";

export const authFormSchema = z.object({
  name: z.string().trim().max(80).optional(),
  email: z.email("Masukkan alamat email yang valid.").max(254),
  password: z.string().min(8, "Kata sandi minimal 8 karakter.").max(128),
});

export const signUpSchema = authFormSchema.extend({
  name: z.string().trim().min(1, "Nama wajib diisi.").max(80),
});

export type AuthFormValues = z.infer<typeof authFormSchema>;
