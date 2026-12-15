import { Image, ImageProps } from 'expo-image';
import { palette } from '@/theme/tokens';

/** Original, static brand geometry. Not a route, location, or character preview. */
export function Orbit({ variant = 'run', dark = false, style }: { variant?: 'run' | 'social' | 'stage' | 'identity'; dark?: boolean; style?: ImageProps['style'] }) {
  const line = dark ? '#2B3D4D' : '#CDDCD7';
  const ink = dark ? palette.mint : palette.ink;
  const graphics = variant === 'social'
    ? `<ellipse cx="144" cy="155" rx="90" ry="90" fill="none" stroke="${line}"/><ellipse cx="232" cy="155" rx="90" ry="90" fill="none" stroke="${line}"/><path d="M188 77a90 90 0 0 1 0 156 90 90 0 0 1 0-156Z" fill="${palette.violet}" opacity=".35"/><circle cx="144" cy="65" r="7" fill="${palette.violet}"/><circle cx="232" cy="245" r="7" fill="${palette.coral}"/><path d="M180 155h16m-8-8v16" stroke="${ink}" stroke-width="2"/>`
    : variant === 'stage'
      ? `<ellipse cx="190" cy="245" rx="145" ry="43" fill="#DDEAE5"/><path d="M45 228v17c0 24 65 43 145 43s145-19 145-43v-17" fill="#D1E1DA"/><ellipse cx="190" cy="228" rx="145" ry="43" fill="#EAF3EF" stroke="#C9DCD2"/><ellipse cx="190" cy="228" rx="114" ry="31" fill="none" stroke="#BBCFC4"/><path d="M130 100V80h20m80 0h20v20m0 80v20h-20m-80 0h-20v-20" fill="none" stroke="#89A99A" stroke-width="2"/><path d="m190 113 25 14v28l-25 14-25-14v-28Z" fill="none" stroke="#9DB7AB" stroke-width="1.5" stroke-dasharray="4 5"/><path d="M190 170v57" stroke="#BCCFC5" stroke-dasharray="3 6"/><circle cx="190" cy="228" r="4" fill="#8CAE9E"/>`
      : variant === 'identity'
        ? `<path d="m190 35 95 55v110l-95 55-95-55V90Z" fill="none" stroke="${line}"/><path d="m190 60 73 42v84l-73 42-73-42v-84Z" fill="none" stroke="${ink}" stroke-width="1.5"/><path d="m163 113 54 31-54 31Z" fill="${ink}"/><path d="M244 81l14 8v17" stroke="${palette.coral}" stroke-width="4" fill="none"/>`
        : `<circle cx="190" cy="150" r="126" fill="none" stroke="${line}"/><circle cx="190" cy="150" r="104" fill="none" stroke="${line}" stroke-dasharray="1 11"/><circle cx="190" cy="150" r="79" fill="none" stroke="${line}"/><path d="M190 24a126 126 0 0 1 119 166" fill="none" stroke="${ink}" stroke-width="2"/><circle cx="309" cy="190" r="7" fill="${ink}"/><path d="m180 113 24 14-22 13 24 14-36 32 13-30-19-12Z" fill="${ink}"/><path d="M52 150h13m250 0h13M190 12v13m0 250v13" stroke="${line}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="380" height="300" viewBox="0 0 380 300">${graphics}</svg>`;
  return <Image source={{ uri: `data:image/svg+xml;utf8,${encodeURIComponent(svg)}` }} style={[{ width: '100%', aspectRatio: 380 / 300 }, style]} contentFit="contain" accessible={false} />;
}
