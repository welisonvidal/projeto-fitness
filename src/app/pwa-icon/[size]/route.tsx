import { ImageResponse } from "next/og";

export async function GET(
  _req: Request,
  ctx: { params: Promise<{ size: string }> },
) {
  const { size } = await ctx.params;
  const s = size === "192" ? 192 : size === "180" ? 180 : 512;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg,#fb923c,#ea580c)",
        }}
      >
        <svg
          width={s * 0.62}
          height={s * 0.62}
          viewBox="0 0 24 24"
          fill="none"
          stroke="white"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="5" cy="19" r="2" fill="white" />
          <path d="M5 17c0-5 6-3 7-7s-3-5-1-7" />
          <path d="M12 10c3 1 7 0 7 5" />
          <circle cx="19" cy="18" r="2.2" fill="white" />
        </svg>
      </div>
    ),
    { width: s, height: s },
  );
}
