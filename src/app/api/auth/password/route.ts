import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiErrorResponse, apiValidationErrorResponse } from '@/lib/apiErrors';
import { changePassword, requireUser } from '@/lib/auth';
import { createRequestRateLimitAttempt, rateLimitHeaders, rateLimitMessage } from '@/lib/requestRateLimit';

const schema = z.object({
  currentPassword: z.string().min(1).max(128),
  newPassword: z.string().min(8).max(128)
});

export async function POST(request: Request) {
  let limiter: ReturnType<typeof createRequestRateLimitAttempt> | undefined;
  try {
    const user = await requireUser();
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return apiValidationErrorResponse('A nova senha precisa ter entre 8 e 128 caracteres.');
    limiter = createRequestRateLimitAttempt({ scope: 'password', request, email: user.email });
    const assessment = limiter.assess();
    if (!assessment.allowed) return NextResponse.json({ error: rateLimitMessage(assessment.retryAfterSeconds) }, { status: 429, headers: rateLimitHeaders(assessment.retryAfterSeconds) });
    await changePassword(parsed.data.currentPassword, parsed.data.newPassword);
    limiter.succeed();
    return NextResponse.json({ success: true });
  } catch (error) {
    const status = (error as { status?: number } | undefined)?.status;
    if (limiter && status && status < 500) limiter.registerFailure();
    return apiErrorResponse(error, 'Não foi possível trocar a senha.');
  }
}
