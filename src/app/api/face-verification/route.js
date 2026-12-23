import { NextResponse } from 'next/server';

export async function POST() {
  return NextResponse.json(
    { error: 'Face verification is handled client-side.' },
    { status: 410 }
  );
}
