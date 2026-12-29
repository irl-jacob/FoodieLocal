# FoodieLocal static demo

Publish main /docs with index.html as the entry point. Relative URLs support project subpaths. [Pages sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Pages overview](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)

Persist cart and simulated orders in browser storage, which can be blocked by browser settings. Use memory when blocked. [MDN localStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/localStorage)

Honor the device motion preference for the headline, price sticker and order progress. [MDN reduced motion](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/At-rules/@media/prefers-reduced-motion)

Run `node menu.test.mjs` for pricing and timing checks.

## Connected storefront

Use a separate database user with permissions limited to FoodieLocal inside the shared Atlas cluster. Multi-chef checkout uses transactions and needs a replica set. [Atlas database roles](https://www.mongodb.com/docs/atlas/security-add-mongodb-users/) · [MongoDB transactions](https://www.mongodb.com/docs/manual/core/transactions/)

Render free web services restrict SMTP and local disk persistence. Use HTTPS delivery for mail and restrict the demo to bundled food photos. [Render free service limits](https://render.com/docs/free) · [Send email API](https://resend.com/docs/api-reference/emails/send-email) · [Blueprint configuration](https://render.com/docs/blueprint-spec)
