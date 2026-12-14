<script setup lang="ts">
import ChangePasswordForm from '@/components/account/ChangePasswordForm.vue';
import PagePlaceholder from '@/components/PagePlaceholder.vue';
// Profilo, competenze e disponibilità arrivano con RF-06/RF-07; la sezione Account (cambio password) è di RF-04.
</script>

<template>
  <PagePlaceholder page="ProfileEditPage" />
  <div class="account">
    <ChangePasswordForm />
  </div>
</template>

<style scoped>
.account {
  padding: 0 1rem 2rem;
}
</style>
