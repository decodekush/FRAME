import { NextRequest, NextResponse } from "next/server";

function getUpstreamBaseUrl(): string {
  return (
    process.env.API_URL ||
    process.env.NEXT_PUBLIC_API_URL ||
    "http://localhost:3001"
  ).replace(/\/$/, "");
}

async function proxyRequest(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await context.params;
  const targetUrl = new URL(
    `${getUpstreamBaseUrl()}/api/v1/${path.join("/")}${request.nextUrl.search}`,
  );

  const headers = new Headers();
  const accept = request.headers.get("accept");
  const contentType = request.headers.get("content-type");
  const ifNoneMatch = request.headers.get("if-none-match");
  const requestId = request.headers.get("x-request-id");

  if (accept) headers.set("accept", accept);
  if (contentType) headers.set("content-type", contentType);
  if (ifNoneMatch) headers.set("if-none-match", ifNoneMatch);
  if (requestId) headers.set("x-request-id", requestId);

  const body =
    request.method === "GET" || request.method === "HEAD"
      ? undefined
      : await request.text();

  try {
    const upstream = await fetch(targetUrl, {
      method: request.method,
      headers,
      body,
      cache: "no-store",
    });

    const responseHeaders = new Headers();
    for (const key of [
      "content-type",
      "cache-control",
      "etag",
      "x-request-id",
      "x-response-time",
      "x-search-latency-ms",
    ]) {
      const value = upstream.headers.get(key);
      if (value) responseHeaders.set(key, value);
    }

    if (upstream.status === 304) {
      return new NextResponse(null, { status: 304, headers: responseHeaders });
    }

    const text = await upstream.text();
    return new NextResponse(text, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return NextResponse.json(
      {
        error: {
          code: "UPSTREAM_UNAVAILABLE",
          message: "Frames API server is temporarily unavailable",
        },
      },
      { status: 502 },
    );
  }
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> },
) {
  return proxyRequest(request, context);
}
