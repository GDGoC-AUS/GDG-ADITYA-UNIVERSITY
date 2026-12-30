'use client';

import React from 'react';

/**
 * Full-page editorial drafting lines and subtle typographic watermarks for Articles.
 */
export function ArticlesEditorialBg() {
  return (
    <div aria-hidden="true" className="articles-editorial-bg">
      <div className="articles-editorial-bg__lines" />
      <span className="articles-glyph articles-glyph--1">Aa</span>
      <span className="articles-glyph articles-glyph--2">&sect;</span>
      <span className="articles-glyph articles-glyph--3">//</span>
      <div className="articles-rule-sweep" />
    </div>
  );
}

/**
 * Full-page developer blueprint coordinate grid & pulsing connected-node SVG for Projects.
 */
export function ProjectsBlueprintBg() {
  return (
    <div aria-hidden="true" className="projects-blueprint-bg">
      <div className="projects-blueprint-bg__grid" />
      <svg
        className="projects-blueprint-bg__nodes"
        viewBox="0 0 1440 720"
        preserveAspectRatio="xMidYMid slice"
        fill="none"
      >
        <g stroke="#1b1c1e" strokeOpacity="0.16" strokeWidth="1.2">
          <line x1="120" y1="110" x2="340" y2="210" />
          <line x1="340" y1="210" x2="580" y2="95" />
          <line x1="580" y1="95" x2="820" y2="240" />
          <line x1="820" y1="240" x2="1080" y2="125" />
          <line x1="1080" y1="125" x2="1320" y2="240" />
          <line x1="340" y1="210" x2="460" y2="420" />
          <line x1="820" y1="240" x2="960" y2="480" />
          <line x1="460" y1="420" x2="720" y2="560" />
          <line x1="720" y1="560" x2="960" y2="480" />
          <line x1="960" y1="480" x2="1240" y2="600" />
        </g>
        <circle className="node-pulse node-pulse--1" cx="120" cy="110" r="4.5" fill="#4285F4" />
        <circle className="node-pulse node-pulse--2" cx="340" cy="210" r="5.5" fill="#34A853" />
        <circle className="node-pulse node-pulse--3" cx="580" cy="95" r="4.5" fill="#FBBC04" />
        <circle className="node-pulse node-pulse--4" cx="820" cy="240" r="5.5" fill="#EA4335" />
        <circle className="node-pulse node-pulse--1" cx="1080" cy="125" r="4.5" fill="#4285F4" />
        <circle className="node-pulse node-pulse--2" cx="1320" cy="240" r="4" fill="#34A853" />
        <circle className="node-pulse node-pulse--3" cx="460" cy="420" r="4.5" fill="#FBBC04" />
        <circle className="node-pulse node-pulse--4" cx="720" cy="560" r="5" fill="#4285F4" />
        <circle className="node-pulse node-pulse--2" cx="960" cy="480" r="4.5" fill="#34A853" />
        <circle className="node-pulse node-pulse--1" cx="1240" cy="600" r="4" fill="#EA4335" />
      </svg>
    </div>
  );
}

/**
 * Full-page continuously flowing horizontal SVG waves for Contact.
 * Uses double-width seamless looping paths translating left-to-right at distinct speeds.
 */
export function ContactWaveBg() {
  return (
    <div aria-hidden="true" className="contact-wave-bg">
      <div className="contact-wave-bg__track contact-wave-bg__track--1">
        <svg viewBox="0 0 2880 320" preserveAspectRatio="none" fill="none">
          <path
            d="M0,160 C240,60 480,260 720,160 C960,60 1200,260 1440,160 C1680,60 1920,260 2160,160 C2400,60 2640,260 2880,160"
            stroke="#4285F4"
            strokeOpacity="0.48"
            strokeWidth="2.4"
          />
        </svg>
      </div>
      <div className="contact-wave-bg__track contact-wave-bg__track--2">
        <svg viewBox="0 0 2880 320" preserveAspectRatio="none" fill="none">
          <path
            d="M0,190 C360,90 360,290 720,190 C1080,90 1080,290 1440,190 C1800,90 1800,290 2160,190 C2520,90 2520,290 2880,190"
            stroke="#34A853"
            strokeOpacity="0.45"
            strokeWidth="2.2"
          />
        </svg>
      </div>
      <div className="contact-wave-bg__track contact-wave-bg__track--3">
        <svg viewBox="0 0 2880 320" preserveAspectRatio="none" fill="none">
          <path
            d="M0,130 C240,230 480,40 720,130 C960,230 1200,40 1440,130 C1680,230 1920,40 2160,130 C2400,230 2640,40 2880,130"
            stroke="#FBBC04"
            strokeOpacity="0.52"
            strokeWidth="1.9"
          />
        </svg>
      </div>
      <div className="contact-wave-bg__track contact-wave-bg__track--4">
        <svg viewBox="0 0 2880 320" preserveAspectRatio="none" fill="none">
          <path
            d="M0,225 C360,150 720,280 1080,205 C1260,165 1350,245 1440,225 C1800,150 2160,280 2520,205 C2700,165 2790,245 2880,225"
            stroke="#EA4335"
            strokeOpacity="0.32"
            strokeWidth="1.6"
          />
        </svg>
      </div>
    </div>
  );
}
