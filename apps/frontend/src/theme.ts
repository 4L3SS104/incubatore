import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/**
 * Tema Nido: Aura di PrimeVue con i colori del design Figma (pagina "Wireframe v1").
 * - primary arancio (#ff5a36 = 500): bottoni principali, link attivi, focus;
 * - superfici calde: sfondo #faf8f5, bordi #e7e3dd, testo #16161d e #6b6b76;
 * - angoli più tondi (campi 14px, card 20px).
 * Gli stessi colori sono anche variabili CSS `--nido-*` in `style.css`, per i componenti nostri.
 */
export const NidoPreset = definePreset(Aura, {
  primitive: {
    borderRadius: { none: '0', xs: '4px', sm: '8px', md: '12px', lg: '14px', xl: '20px' },
  },
  semantic: {
    primary: {
      50: '#fff4f1',
      100: '#ffe8e1',
      200: '#ffcfc2',
      300: '#ffad98',
      400: '#ff8463',
      500: '#ff5a36',
      600: '#ed4220',
      700: '#c73317',
      800: '#a32c17',
      900: '#862a19',
      950: '#491109',
    },
    colorScheme: {
      light: {
        surface: {
          0: '#ffffff',
          50: '#faf8f5',
          100: '#f3f1ee',
          200: '#e7e3dd',
          300: '#d9d4cc',
          400: '#a0a0aa',
          500: '#6b6b76',
          600: '#52525b',
          700: '#3a3a42',
          800: '#26262d',
          900: '#16161d',
          950: '#0c0c10',
        },
      },
    },
  },
});
