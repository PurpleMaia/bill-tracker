import { NextRequest, NextResponse } from 'next/server';
import { optionalSession } from '@/lib/auth/auth-guards';
import { getCommitteeOptions } from '@/db/queries/committees';

/** Fetch arm for data.committees.getOptions: active committees for the search filter. */
export async function GET(request: NextRequest) {
  try {
    await optionalSession.fromRequest(request);
    const options = await getCommitteeOptions();
    return NextResponse.json(options, { status: 200 });
  } catch (error: any) {
    if (error?.statusCode) {
      return NextResponse.json({ error: error.message }, { status: error.statusCode });
    }
    console.error('Error in committee options GET:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
