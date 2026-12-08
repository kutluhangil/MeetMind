import { NextResponse } from 'next/server';

export function isDemoUser(user: { id?: string } | null | undefined): boolean {
  return user?.id === 'demo-user';
}

export function demoForbiddenResponse() {
  return NextResponse.json(
    { error: 'Demo mode is read-only. Please sign in to make changes.' },
    { status: 403 }
  );
}
