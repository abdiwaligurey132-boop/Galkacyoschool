import React, { useState } from 'react';
import { GraduationCap } from 'lucide-react';

interface AvatarProps {
  src?: string | null;
  name: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const sizeClasses: Record<string, string> = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-20 h-20 text-xl',
};

export const Avatar: React.FC<AvatarProps> = ({ src, name, size = 'md', className = '' }) => {
  const [failed, setFailed] = useState(false);
  const initials = (name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map(p => p[0]?.toUpperCase() || '')
    .join('');

  if (!src || failed) {
    return (
      <div
        className={`${sizeClasses[size]} rounded-full bg-slate-200 text-slate-700 font-semibold flex items-center justify-center shrink-0 select-none ${className}`}
        aria-label={name}
      >
        {initials || '?'}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={name}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`${sizeClasses[size]} rounded-full object-cover shrink-0 bg-slate-100 ${className}`}
    />
  );
};

interface SchoolBrandMarkProps {
  logoUrl?: string;
  name: string;
  light?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const SchoolBrandMark: React.FC<SchoolBrandMarkProps> = ({
  logoUrl,
  name,
  light = false,
  size = 'md',
}) => {
  const [failed, setFailed] = useState(false);
  const box = size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const text = size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base';

  return (
    <div className="flex items-center gap-2.5 min-w-0">
      {logoUrl && !failed ? (
        <img
          src={logoUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`${box} rounded-lg object-contain bg-white p-0.5 shrink-0`}
        />
      ) : (
        <div
          className={`${box} rounded-lg flex items-center justify-center shrink-0 ${
            light ? 'bg-white/15 text-white' : 'school-primary-bg text-white'
          }`}
        >
          <GraduationCap className="w-5 h-5" />
        </div>
      )}
      <span
        className={`font-display font-bold tracking-tight truncate whitespace-nowrap ${text} ${
          light ? 'text-white' : 'text-slate-900'
        }`}
      >
        {name}
      </span>
    </div>
  );
};

interface SafeImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallbackLabel?: string;
}

export const SafeImage: React.FC<SafeImageProps> = ({ src, alt, className = '', fallbackLabel }) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`bg-gradient-to-br from-slate-800 via-blue-950 to-slate-900 flex flex-col items-center justify-center text-white/80 p-6 ${className}`}
      >
        <GraduationCap className="w-10 h-10 mb-2 opacity-70" />
        <span className="text-sm font-medium text-center">{fallbackLabel || alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
