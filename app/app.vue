<template>
  <NuxtRouteAnnouncer />
  <NuxtPage />
</template>

<style>
*,
*::before,
*::after {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}
html,
body,
#__nuxt {
  width: 100%;
  background: #0a0a0a;
  /* No usar overflow:hidden — Lenis maneja el scroll suave */
}
body {
  font-family: 'Regular', system-ui, sans-serif;
  color: #f0f0f0;
}
</style>
