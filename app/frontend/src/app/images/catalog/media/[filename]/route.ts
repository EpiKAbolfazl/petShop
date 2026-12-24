const filenamePattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/;

// Keep uploaded images on a same-origin path supported by Next.js image optimization.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ filename: string }> },
) {
  const { filename } = await params;
  if (!filenamePattern.test(filename))
    return new Response(null, { status: 404 });
  const api = (
    process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1'
  ).replace(/\/+$/, '');
  try {
    const result = await fetch(`${api}/media/products/${filename}`, {
      cache: 'no-store',
      redirect: 'error',
    });
    if (!result.ok)
      return new Response(null, { status: result.status === 404 ? 404 : 502 });
    const type = filename.endsWith('.jpg')
      ? 'image/jpeg'
      : `image/${filename.split('.').at(-1)}`;
    if (result.headers.get('Content-Type') !== type)
      return new Response(null, { status: 502 });
    return new Response(result.body, {
      headers: {
        'Content-Type': type,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'public, max-age=60',
      },
    });
  } catch {
    return new Response(null, { status: 502 });
  }
}
