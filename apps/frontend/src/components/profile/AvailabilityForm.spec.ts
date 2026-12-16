import Aura from '@primeuix/themes/aura';
import { mount } from '@vue/test-utils';
import PrimeVue from 'primevue/config';
import { describe, expect, it } from 'vitest';
import { i18n } from '@/i18n';
import AvailabilityForm from './AvailabilityForm.vue';
import { emptyAvailability } from './availability';

describe('AvailabilityForm', () => {
  it('le ore a settimana hanno i bottoni − e + ai lati, grandi da toccare (non due frecce minuscole una sopra l\'altra)', () => {
    const draft = { ...emptyAvailability(), hoursPerWeek: 6 };
    const wrapper = mount(AvailabilityForm, {
      props: { modelValue: draft },
      global: { plugins: [i18n, [PrimeVue, { theme: { preset: Aura } }]] },
    });

    const hours = wrapper.get('.hours');
    expect(hours.classes()).toContain('p-inputnumber-horizontal');
  });
});
