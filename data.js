/* data.js - fake data for the Scene Editor prototype, as plain JS objects.
   Loaded before app.js, which reads it from window.APP_DATA. */

window.APP_DATA = {
  // The scene being edited when the page opens.
  scene: {
    layout: 'side-by-side',
    stageBackground: true,
    content: { name: 'Product Roadmap Q1 2024', slides: 24 },
    // slot index (0-based) -> person id
    assignments: { 0: 'dana-levi' }
  },

  // View options. maxSpeakers is the limit of each layout; defaultSpeakers is where the slider starts.
  // Speaker only = up to 10 and Side by side = up to 3 come from the product.
  // Floating = 1 and Gallery view = 5 are assumptions taken from the layout thumbnails.
  layouts: [
    { id: 'speaker-only', label: 'Speaker only', maxSpeakers: 10, defaultSpeakers: 3, hasContent: false },
    { id: 'side-by-side', label: 'Side by side', maxSpeakers: 3,  defaultSpeakers: 3, hasContent: true },
    { id: 'floating',     label: 'Floating',     maxSpeakers: 1,  defaultSpeakers: 1, hasContent: true },
    { id: 'gallery',      label: 'Gallery view', maxSpeakers: 5,  defaultSpeakers: 5, hasContent: true },
    { id: 'content-only', label: 'Content only', maxSpeakers: 0,  defaultSpeakers: 0, hasContent: true }
  ],

  // People in the organization. Only these can be assigned (there is no invite).
  people: [
    { id: 'dana-levi',      name: 'Dana Levi',       email: 'dana.levi@example.com',       title: 'Head of Product' },
    { id: 'maya-cohen',     name: 'Maya Cohen',      email: 'maya.cohen@example.com',      title: 'Product Manager' },
    { id: 'noa-shapiro',    name: 'Noa Shapiro',     email: 'noa.shapiro@example.com',     title: 'UX Lead' },
    { id: 'daniel-park',    name: 'Daniel Park',     email: 'daniel.park@example.com',     title: 'Engineering Manager' },
    { id: 'elizabeth-oliver', name: 'Elizabeth Oliver', email: 'elizabeth.oliver@example.com', title: 'VP Marketing' },
    { id: 'lynn-chen',      name: 'Lynn Chen',       email: 'lynn.chen@example.com',       title: 'Solutions Engineer' },
    { id: 'marcus-reed',    name: 'Marcus Reed',     email: 'marcus.reed@example.com',     title: 'Customer Success Manager' },
    { id: 'patrick-murphy', name: 'Patrick Murphy',  email: 'patrick.murphy@example.com',  title: 'Sales Director' },
    { id: 'julia-santos',   name: 'Julia Santos',    email: 'julia.santos@example.com',    title: 'Events Producer' },
    { id: 'tom-baker',      name: 'Tom Baker',       email: 'tom.baker@example.com',       title: 'Developer Advocate' },
    { id: 'amira-haddad',   name: 'Amira Haddad',    email: 'amira.haddad@example.com',    title: 'Data Analyst' },
    { id: 'oliver-grant',   name: 'Oliver Grant',    email: 'oliver.grant@example.com',    title: 'Chief Technology Officer' },
    { id: 'sara-lindqvist', name: 'Sara Lindqvist',  email: 'sara.lindqvist@example.com',  title: 'Learning Specialist' },
    { id: 'yuki-tanaka',    name: 'Yuki Tanaka',     email: 'yuki.tanaka@example.com',     title: 'Video Producer' }
  ]
};
