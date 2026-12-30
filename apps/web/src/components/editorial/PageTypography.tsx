'use client';

import React from 'react';
import BlurText from '@/components/react-bits/BlurText';
import GradientText from '@/components/react-bits/GradientText';
import ShinyText from '@/components/react-bits/ShinyText';
import DecryptedText from '@/components/react-bits/DecryptedText';
import GlitchText from '@/components/react-bits/GlitchText';
import TrueFocus from '@/components/react-bits/TrueFocus';
import CountUp from '@/components/react-bits/CountUp';
import RotatingText from '@/components/react-bits/RotatingText';
import TextType from '@/components/react-bits/TextType';
import TextLoop from '@/components/react-bits/TextLoop';
import TechText from '@/components/react-bits/TechText';

export function HeroBlurText({
  text,
  className = '',
  delay = 65
}: {
  text: string;
  className?: string;
  delay?: number;
}) {
  return (
    <BlurText
      text={text}
      delay={delay}
      animateBy="words"
      direction="top"
      className={className}
    />
  );
}

export function GdgGradientWord({
  children,
  className = ''
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <GradientText
      colors={['#4285F4', '#34A853', '#FBBC04', '#EA4335', '#4285F4']}
      animationSpeed={6.5}
      showBorder={false}
      className={className}
    >
      {children}
    </GradientText>
  );
}

export function EyebrowShiny({
  text,
  className = ''
}: {
  text: string;
  className?: string;
}) {
  return <ShinyText text={text} speed={3.2} className={className} />;
}

export function DecryptAccent({
  text,
  className = ''
}: {
  text: string;
  className?: string;
}) {
  return (
    <DecryptedText
      text={text}
      speed={48}
      animateOn="view"
      revealDirection="start"
      className={className}
    />
  );
}

export function GlitchHeadingWord({
  text,
  className = ''
}: {
  text: string;
  className?: string;
}) {
  return (
    <GlitchText
      speed={1.2}
      enableShadows={true}
      enableOnHover={false}
      className={className}
    >
      {text}
    </GlitchText>
  );
}

export function FocusHeading({
  sentence,
  borderColor = '#4285F4'
}: {
  sentence: string;
  borderColor?: string;
}) {
  return (
    <TrueFocus
      sentence={sentence}
      manualMode={false}
      blurAmount={3}
      borderColor={borderColor}
      animationDuration={0.65}
      pauseBetweenAnimations={1.6}
    />
  );
}

export function CountUpStat({
  to,
  className = ''
}: {
  to: number;
  className?: string;
}) {
  return <CountUp from={0} to={to} duration={1.1} className={className} />;
}

export function HeroRotatingWord() {
  return (
    <RotatingText
      texts={['matters', 'ships', 'helps', 'connects']}
      rotationInterval={2600}
      staggerDuration={0.025}
      mainClassName="inline-flex overflow-hidden text-[#4285F4] align-baseline"
      elementLevelClassName="inline-block"
    />
  );
}

export function IntroTextType({ text }: { text: string | string[] }) {
  return (
    <TextType
      text={text}
      typingSpeed={42}
      pauseDuration={2200}
      showCursor={true}
      cursorStyle="bar"
      cursorColor="#4285F4"
      className="text-inherit"
    />
  );
}

export function ChapterTextLoop() {
  return (
    <div className="w-full overflow-hidden py-4 bg-[#101114] text-[#f7f7f2] border-y border-white/10">
      <TextLoop
        text="WORKSHOPS • TECH TALKS • BUILD SESSIONS • HACKATHONS • COMMUNITY"
        shape="line"
        speed={42}
        fontSize={16}
        fontWeight={600}
        letterSpacing={0.14}
        color="#f7f7f2"
        pauseOnHover={true}
      />
    </div>
  );
}

export function StackTechHeading() {
  return (
    <div className="w-full max-w-[1200px] mx-auto px-5 pt-6 pb-2 overflow-hidden">
      <TechText
        text="TECH STACK"
        fontSize={22}
        fontWeight={700}
        color="#101114"
        accentColor="#4285F4"
        align="left"
      />
    </div>
  );
}
