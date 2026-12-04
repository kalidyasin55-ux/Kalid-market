import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenAI } from '@google/genai';
import { createServerSupabase } from '@/lib/supabase/server';

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY is not configured on the server.' },
        { status: 500 }
      );
    }

    const body = await req.json();
    const { action, payload, language = 'en' } = body;

    const ai = new GoogleGenAI({ apiKey });
    const model = 'gemini-2.5-flash';

    const supabase = await createServerSupabase();
    const { data: { user } } = await supabase.auth.getUser();

    let systemInstruction = '';
    let userPrompt = '';

    switch (action) {
      case 'support_assistant': {
        systemInstruction = `You are the official AI Customer Support & Help Center Assistant for KALID MARKETPLACE (Ethiopia's premier social media & digital asset escrow marketplace).
Respond fluently in ${language === 'am' ? 'Amharic (አማርኛ)' : 'English'} (or match the user's language if they write in Amharic or English).
Explain how escrow works (5% fee, buyer funds held safely until social media account credentials & email ownership are verified), supported Ethiopian payment methods (Telebirr, CBE, Chapa, Bank Transfer), buyer safety tips, and seller verification. Be concise, polite, and accurate.`;
        userPrompt = payload?.message || 'How does Kalid Marketplace work?';
        break;
      }

      case 'generate_listing_description': {
        if (!user) {
          return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        }
        systemInstruction = `You are an expert digital marketing copywriter for KALID MARKETPLACE.
Write a compelling, trustworthy, high-converting marketplace listing description in ${language === 'am' ? 'Amharic' : 'English'} for a social media account being sold.
Highlight audience demographics, monetization status, niche value, and safe escrow transfer. Keep it structured with bullet points and under 180 words.`;
        userPrompt = `Platform: ${payload?.platform}
Account Title: ${payload?.title}
Category/Niche: ${payload?.category}
Followers: ${payload?.followers}
Engagement Rate: ${payload?.engagementRate}%
Monetized: ${payload?.monetized ? 'Yes' : 'No'}
Additional Notes: ${payload?.notes || 'Clean history, original email included'}`;
        break;
      }

      case 'smart_search': {
        systemInstruction = `You are the AI Search & Discovery Assistant for KALID MARKETPLACE.
Given a user's natural language search query (in English or Amharic), extract structured filter recommendations AND provide a brief helpful recommendation.
Return ONLY valid JSON with keys: { "platform": string | null, "maxPrice": number | null, "minFollowers": number | null, "keywords": string, "advice": string }.
Valid platforms: "TikTok", "Instagram", "YouTube", "Telegram", "Facebook", "X", "Snapchat", null.`;
        userPrompt = `User search query: "${payload?.query || ''}"`;
        break;
      }

      case 'admin_summarize_dispute': {
        if (!user) {
          return NextResponse.json({ error: 'Authentication required' }, { status: 401 });
        }
        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', user.id)
          .single();

        if (!profile || !['moderator', 'admin', 'super_admin'].includes(profile.role)) {
          return NextResponse.json({ error: 'Forbidden: Admin role required' }, { status: 403 });
        }

        systemInstruction = `You are an impartial Senior Trust & Safety Analyst assisting Super Admins on KALID MARKETPLACE.
Analyze the dispute details and conversation log. Provide:
1. Executive Summary (2-3 sentences)
2. Key Evidence & Red Flags
3. Recommended Escrow Resolution (Release to Seller vs Refund Buyer) with clear reasoning.`;
        userPrompt = `Dispute Reason: ${payload?.reason}
Order Amount: ${payload?.amount} ETB
Conversation Transcript:
${payload?.transcript || 'No transcript provided.'}`;
        break;
      }

      default:
        return NextResponse.json({ error: 'Unknown AI action' }, { status: 400 });
    }

    const response = await ai.models.generateContent({
      model,
      contents: userPrompt,
      config: {
        systemInstruction,
        temperature: action === 'smart_search' ? 0.1 : 0.6,
      },
    });

    const text = response.text || '';

    if (action === 'smart_search') {
      try {
        const cleaned = text.replace(/```json|```/g, '').trim();
        return NextResponse.json({ result: JSON.parse(cleaned) });
      } catch {
        return NextResponse.json({
          result: { platform: null, maxPrice: null, minFollowers: null, keywords: payload?.query || '', advice: text },
        });
      }
    }

    return NextResponse.json({ reply: text });
  } catch (err: unknown) {
    console.error('Gemini AI Route Error:', err);
    const message = err instanceof Error ? err.message : 'Internal AI server error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
