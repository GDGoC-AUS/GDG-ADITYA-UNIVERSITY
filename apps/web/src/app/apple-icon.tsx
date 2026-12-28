import { ImageResponse } from 'next/og';

export const size = {
  width: 180,
  height: 180
};

export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: '#FFFFFF'
      }}
    >
      <svg width="136" height="76" viewBox="0 0 64 36" fill="none">
        <path
          d="M25.2 6.8L10.6 15.3C8.5 16.5 8.5 19.5 10.6 20.7L14.8 23.1L29.6 14.5C31.7 13.3 31.7 10.3 29.6 9.1L25.2 6.8Z"
          fill="#EA4335"
        />
        <path
          d="M25.2 29.2L10.6 20.7C8.5 19.5 8.5 16.5 10.6 15.3L14.8 12.9L29.6 21.5C31.7 22.7 31.7 25.7 29.6 26.9L25.2 29.2Z"
          fill="#4285F4"
        />
        <path
          d="M38.8 6.8L53.4 15.3C55.5 16.5 55.5 19.5 53.4 20.7L49.2 23.1L34.4 14.5C32.3 13.3 32.3 10.3 34.4 9.1L38.8 6.8Z"
          fill="#34A853"
        />
        <path
          d="M38.8 29.2L53.4 20.7C55.5 19.5 55.5 16.5 53.4 15.3L49.2 12.9L34.4 21.5C32.3 22.7 32.3 25.7 34.4 26.9L38.8 29.2Z"
          fill="#FBBC04"
        />
      </svg>
    </div>,
    { ...size }
  );
}
