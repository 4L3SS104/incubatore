import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/**
 * Tema Nido: Aura di PrimeVue con i colori del design Figma, pagina "Modalità notte".
 * Nido usa solo la modalità notte: `main.ts` attiva lo schema `dark` con la classe `nido-dark` su `<html>`.
 * - primary corallo (#ff5a36 = 500): bottoni principali, link, focus;
 * - superfici: fondo #121216, card #1c1c22, campi e chip #26262e, bordi #2e2e36;
 * - testo #f2f0ec e #a3a3ae; angoli tondi (campi 14px, card 20px).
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
      dark: {
        // Dalla luce al buio: 0 = testo, 400 = testo secondario, 700 = bordi, 900 = card, 950 = fondo pagina.
        surface: {
          0: '#f2f0ec',
          50: '#e9e7e3',
          100: '#d9d7d3',
          200: '#c2c1c6',
          300: '#b3b3bd',
          400: '#a3a3ae',
          500: '#8e8e99',
          600: '#3a3a44',
          700: '#2e2e36',
          800: '#26262e',
          900: '#1c1c22',
          950: '#121216',
        },
        primary: {
          color: '{primary.500}',
          contrastColor: '#ffffff',
          hoverColor: '{primary.400}',
          activeColor: '{primary.600}',
        },
        highlight: {
          background: '#3a2119',
          focusBackground: '#4a2a1f',
          color: '{primary.300}',
          focusColor: '{primary.200}',
        },
        formField: {
          background: '{surface.800}',
          filledBackground: '{surface.800}',
          disabledBackground: '{surface.900}',
          borderColor: '{surface.700}',
          hoverBorderColor: '{surface.600}',
          placeholderColor: '{surface.500}',
          iconColor: '{surface.500}',
          floatLabelColor: '{surface.500}',
        },
        content: {
          background: '{surface.900}',
          hoverBackground: '{surface.800}',
          borderColor: '{surface.700}',
        },
        overlay: {
          select: { background: '{surface.900}', borderColor: '{surface.700}' },
          popover: { background: '{surface.900}', borderColor: '{surface.700}' },
          modal: { background: '{surface.900}', borderColor: '{surface.700}' },
        },
      },
    },
  },
  components: {
    // Avatar con le iniziali: lettere più piccole, così due iniziali stanno nel cerchio.
    avatar: { root: { fontSize: '0.75rem' } },
    // Bottoni: testo in semi-grassetto; quelli neutri (secondary) con testo chiaro invece del grigio di Aura.
    button: {
      root: { label: { fontWeight: '600' } },
      colorScheme: {
        dark: {
          root: {
            secondary: {
              background: '{surface.800}',
              hoverBackground: '{surface.700}',
              borderColor: '{surface.700}',
              hoverBorderColor: '{surface.600}',
              color: '{surface.0}',
              hoverColor: '{surface.0}',
            },
          },
          outlined: { secondary: { borderColor: '{surface.600}', color: '{surface.0}' } },
          text: { secondary: { color: '{surface.100}' } },
        },
      },
    },
  },
});
