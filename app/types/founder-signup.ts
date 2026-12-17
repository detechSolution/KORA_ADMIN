export type FounderSignup = {
  id: number;
  fullName: string;
  email: string;
  whatsappNumber: string;
  interests: string[];
  signedUpAt: string;
};

export type FounderSignupFilters = {
  page?: number;
  limit?: number;
  q?: string;
  interest?: string;
  signedUpFrom?: string | null;
  signedUpTo?: string | null;
};

export type FounderSignupResponse = {
  data: FounderSignup[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};
