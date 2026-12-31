import { NextRequest } from 'next/server';

export interface AudienceClientMetadata {
  ip: string | null;
  location: string | null;
  userAgent: string | null;
  deviceType: 'mobile' | 'tablet' | 'desktop' | 'unknown';
  deviceModel: string | null;
  browserName: string;
  osName: string;
}

function safeDecode(value: string | null): string {
  if (!value) return '';
  try {
    return decodeURIComponent(value).trim();
  } catch {
    return value.trim();
  }
}

export function extractAudienceClientMetadata(req: NextRequest): AudienceClientMetadata {
  const rawForwarded = req.headers.get('x-forwarded-for');
  const firstForwardedIp = rawForwarded ? rawForwarded.split(',')[0]?.trim() : '';
  const realIp = req.headers.get('x-real-ip')?.trim() || '';
  const ip = firstForwardedIp || realIp || req.ip || null;

  // Vercel Edge Geo headers (free, zero external network latency)
  const city = safeDecode(req.headers.get('x-vercel-ip-city'));
  const region = safeDecode(req.headers.get('x-vercel-ip-country-region'));
  const country = safeDecode(req.headers.get('x-vercel-ip-country'));
  const locationParts = [city, region, country].filter(Boolean);
  const location = locationParts.length > 0 ? locationParts.join(', ') : null;

  const userAgent = req.headers.get('user-agent')?.trim() || null;
  const chModel = safeDecode(req.headers.get('sec-ch-ua-model')).replace(/^"|"$/g, '');
  const ua = userAgent || '';

  // 1. OS detection
  let osName = 'Unknown OS';
  const iosMatch = ua.match(/OS (\d+[._]\d+(?:[._]\d+)?)/i);
  const androidMatch = ua.match(/Android (\d+(?:\.\d+)?)/i);
  if (/iPhone|iPad|iPod/i.test(ua)) {
    osName = iosMatch ? `iOS ${iosMatch[1].replace(/_/g, '.')}` : 'iOS';
  } else if (/Android/i.test(ua)) {
    osName = androidMatch ? `Android ${androidMatch[1]}` : 'Android';
  } else if (/Mac OS X/i.test(ua)) {
    osName = 'macOS';
  } else if (/Windows NT 10/i.test(ua)) {
    osName = 'Windows 10/11';
  } else if (/Windows/i.test(ua)) {
    osName = 'Windows';
  } else if (/CrOS/i.test(ua)) {
    osName = 'ChromeOS';
  } else if (/Linux/i.test(ua)) {
    osName = 'Linux';
  }

  // 2. Device type & phone model
  let deviceType: AudienceClientMetadata['deviceType'] = 'unknown';
  let deviceModel: string | null = chModel || null;

  if (/iPad/i.test(ua) || (/Macintosh/i.test(ua) && /Mobile/i.test(ua))) {
    deviceType = 'tablet';
    deviceModel = deviceModel || 'iPad';
  } else if (/iPhone/i.test(ua)) {
    deviceType = 'mobile';
    deviceModel = deviceModel || 'iPhone';
  } else if (/iPod/i.test(ua)) {
    deviceType = 'mobile';
    deviceModel = deviceModel || 'iPod';
  } else if (/Android/i.test(ua)) {
    deviceType = /Mobile/i.test(ua) ? 'mobile' : 'tablet';
    if (!deviceModel) {
      // Android UA commonly carries "; <model> Build/"
      const modelMatch = ua.match(/Android\s+[^;)]+;\s*([^;)]+?)(?:\s+Build\/|[;)])/i);
      if (modelMatch && modelMatch[1]) {
        const cleaned = modelMatch[1].trim();
        if (cleaned && cleaned.toLowerCase() !== 'wv' && cleaned.toLowerCase() !== 'k') {
          deviceModel = cleaned.slice(0, 60);
        }
      }
      if (!deviceModel) {
        deviceModel = deviceType === 'tablet' ? 'Android Tablet' : 'Android Phone';
      }
    }
  } else if (/Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua)) {
    deviceType = 'mobile';
    deviceModel = deviceModel || 'Mobile Device';
  } else if (/Mac OS X|Windows|Linux|CrOS/i.test(ua)) {
    deviceType = 'desktop';
    if (!deviceModel) {
      if (/Mac OS X/i.test(ua)) deviceModel = 'Mac';
      else if (/Windows/i.test(ua)) deviceModel = 'Windows PC';
      else if (/CrOS/i.test(ua)) deviceModel = 'Chromebook';
      else deviceModel = 'Linux PC';
    }
  }

  // 3. Browser / In-App WebView detection
  let browserName = 'Unknown Browser';
  if (/WhatsApp/i.test(ua)) {
    browserName = 'WhatsApp In-App';
  } else if (/FBAN|FBAV/i.test(ua)) {
    browserName = 'Facebook In-App';
  } else if (/Instagram/i.test(ua)) {
    browserName = 'Instagram In-App';
  } else if (/SamsungBrowser/i.test(ua)) {
    browserName = 'Samsung Internet';
  } else if (/EdgA?|EdgiOS/i.test(ua)) {
    browserName = 'Edge';
  } else if (/OPR\/|Opera/i.test(ua)) {
    browserName = 'Opera';
  } else if (/CriOS/i.test(ua)) {
    browserName = 'Chrome (iOS)';
  } else if (/FxiOS/i.test(ua)) {
    browserName = 'Firefox (iOS)';
  } else if (/Chrome\//i.test(ua) && !/Chromium/i.test(ua)) {
    browserName = 'Chrome';
  } else if (/Firefox\//i.test(ua)) {
    browserName = 'Firefox';
  } else if (/Safari\//i.test(ua)) {
    browserName = 'Safari';
  }

  return {
    ip,
    location,
    userAgent,
    deviceType,
    deviceModel,
    browserName,
    osName,
  };
}
