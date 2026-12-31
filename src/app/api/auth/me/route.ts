import { NextResponse } from 'next/server';
import { z } from 'zod';
import { apiErrorResponse, apiValidationErrorResponse } from '@/lib/apiErrors';
import { getCurrentUser, updateUserName } from '@/lib/auth';

export async function GET() {
  try {
    return NextResponse.json({ user: await getCurrentUser() });
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível carregar a sessão.');
  }
}

const updateSchema = z.object({ name: z.string().trim().min(2).max(80) });

export async function PATCH(request: Request) {
  try {
    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return apiValidationErrorResponse('O nome precisa ter entre 2 e 80 caracteres.');
    return NextResponse.json({ user: await updateUserName(parsed.data.name) });
  } catch (error) {
    return apiErrorResponse(error, 'Não foi possível salvar o nome.');
  }
}
