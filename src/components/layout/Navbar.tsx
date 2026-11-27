/**
 * LEONI QualiTrack - Barre Supérieure (Navbar)
 * Gestion du site actif, sélecteur de rôle pour test immédiat, et bascule FR/AR avec support RTL.
 */

import React from 'react';
import {
  Globe,
  Building2,
  UserCheck,
  ChevronDown,
  Layers,
  RotateCcw,
  Presentation
} from 'lucide-react';
import { Language, Site, UserProfile } from '../../types';
import { TRANSLATIONS, getRoleLabel, getSiteDisplayName, L } from '../../i18n/translations';

interface NavbarProps {
  currentSite: Site | null;
  allSites: Site[];
  onSelectSite: (siteId: string) => void;
  currentUser: UserProfile;
  allUsers: UserProfile[];
  onSelectUser: (user: UserProfile) => void;
  lang: Language;
  onSelectLang: (lang: Language) => void;
  onResetDemo: () => void;
  isDemoMode: boolean;
  onToggleDemoMode: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentSite,
  allSites,
  onSelectSite,
  currentUser,
  allUsers,
  onSelectUser,
  lang,
  onSelectLang,
  onResetDemo,
  isDemoMode,
  onToggleDemoMode
}) => {
  const t = TRANSLATIONS[lang];

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 shadow-2xs">
      <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between min-h-[64px] sm:min-h-[72px] py-2 gap-3 sm:gap-4">
          {/* Logo & Identité LEONI (Protégé contre tout débordement ou repli) */}
          <div className="flex items-center gap-2.5 sm:gap-3 shrink-0 min-w-0">
            <div className="w-10 h-10 sm:w-11 sm:h-11 bg-blue-700 text-white rounded-xl flex items-center justify-center font-extrabold tracking-wider text-xs sm:text-sm shadow-xs shrink-0 select-none">
              LEONI
            </div>
            <div className="flex flex-col justify-center min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-slate-900 tracking-tight text-sm sm:text-base lg:text-lg whitespace-nowrap">
                  {t.appTitle}
                </span>
                <span className="hidden sm:inline-flex items-center px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 rounded-md border border-blue-200 shrink-0 whitespace-nowrap">
                  {t.pilotSiteBadge}
                </span>
              </div>
              <p className="text-[11px] sm:text-xs text-slate-500 truncate max-w-[220px] md:max-w-xs lg:max-w-md hidden md:block leading-tight mt-0.5">
                {t.appSubtitle}
              </p>
            </div>
          </div>

          {/* Outils & Contrôles */}
          <div
            data-demo-target="navbar-controls"
            className="flex items-center gap-1.5 sm:gap-2.5 shrink-0"
          >
            {/* Switch Demo Mode (Board Presentation) */}
            <button
              type="button"
              role="switch"
              aria-checked={isDemoMode}
              onClick={onToggleDemoMode}
              className={`min-h-[44px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition-all cursor-pointer shrink-0 whitespace-nowrap shadow-2xs ${
                isDemoMode
                  ? 'bg-blue-700 border-blue-600 text-white shadow-sm'
                  : 'bg-slate-50 hover:bg-blue-50 border-slate-300 text-slate-700 hover:border-blue-400 hover:text-blue-800'
              }`}
              title={L(
                lang,
                'Activer le mode présentation Board avec flèches guidées',
                'Toggle guided Board presentation mode with screen arrows',
                'تفعيل وضع العرض التقديمي مع الأسهم التوجيهية'
              )}
            >
              <Presentation className={`w-4 h-4 shrink-0 ${isDemoMode ? 'text-amber-300' : 'text-blue-700'}`} />
              <span className="hidden sm:inline">Demo Mode</span>
              <span
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0 ${
                  isDemoMode ? 'bg-blue-400' : 'bg-slate-300'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                    isDemoMode ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </span>
            </button>

            {/* Filtre / Sélecteur de Site & Rôle */}
            <div data-demo-target="navbar-site-role" className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
              <div className="relative shrink-0">
                <label htmlFor="site-select" className="sr-only">{t.site}</label>
                <div className="flex items-center min-h-[44px] px-2 sm:px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-xl text-xs sm:text-sm font-medium text-slate-700 transition-colors">
                  <Building2 className="w-4 h-4 text-blue-700 shrink-0 mx-1" />
                  <select
                    id="site-select"
                    value={currentSite?.id || ''}
                    onChange={(e) => onSelectSite(e.target.value)}
                    className="bg-transparent text-slate-800 font-semibold focus:outline-hidden cursor-pointer pr-2 max-w-[110px] sm:max-w-[160px] md:max-w-[190px] xl:max-w-[240px] truncate text-xs sm:text-sm"
                  >
                    {allSites.map((site) => (
                      <option key={site.id} value={site.id}>
                        {getSiteDisplayName(site.nom, lang)} {site.estPilote ? t.pilotTag : ''}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Sélecteur de Profil / Rôle pour tester l'authentification et les habilitations */}
              <div className="relative shrink-0">
                <label htmlFor="role-select" className="sr-only">{t.userRole}</label>
                <div className="flex items-center min-h-[44px] px-2 sm:px-2.5 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-300 rounded-xl text-xs sm:text-sm font-medium text-slate-700 transition-colors">
                  <UserCheck className="w-4 h-4 text-emerald-600 shrink-0 mx-1" />
                  <div className="flex flex-col text-start min-w-0">
                    <span className="text-[10px] text-slate-400 uppercase font-bold leading-none truncate max-w-[110px] sm:max-w-[150px]">
                      {t.activeRoleLabel} ({currentUser.matricule})
                    </span>
                    <select
                      id="role-select"
                      value={currentUser.id}
                      onChange={(e) => {
                        const found = allUsers.find((u) => u.id === e.target.value);
                        if (found) onSelectUser(found);
                      }}
                      className="bg-transparent font-bold text-slate-800 focus:outline-hidden cursor-pointer pr-2 text-xs max-w-[110px] sm:max-w-[150px] xl:max-w-[190px] truncate"
                    >
                      {allUsers.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.prenom} {u.nom} — {getRoleLabel(u.role, lang)}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Sélecteur de Langue (FR / EN / AR) */}
            <div data-demo-target="navbar-lang" className="relative shrink-0">
              <label htmlFor="lang-select" className="sr-only">{t.language}</label>
              <div
                className="flex items-center min-h-[44px] px-2 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs sm:text-sm gap-1 shadow-2xs transition-colors"
                title={L(lang, 'Choisir la langue (Français / English / العربية)', 'Select language (Français / English / العربية)', 'اختر اللغة (Français / English / العربية)')}
              >
                <Globe className="w-4 h-4 text-blue-700 shrink-0" />
                <select
                  id="lang-select"
                  value={lang}
                  onChange={(e) => onSelectLang(e.target.value as Language)}
                  aria-label={t.language}
                  className="bg-transparent font-extrabold text-slate-800 focus:outline-hidden cursor-pointer pr-1 text-xs sm:text-sm"
                >
                  <option value="fr">FR</option>
                  <option value="en">EN</option>
                  <option value="ar">AR</option>
                </select>
              </div>
            </div>

            {/* Réinitialisation Démo */}
            <button
              type="button"
              onClick={onResetDemo}
              className="min-h-[44px] min-w-[44px] px-2 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer transition-colors shrink-0"
              title={t.resetDemoTitle}
              aria-label={t.resetDemoTitle}
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
