export const dynamic = "force-static";

export default function RootPage() {
  return (
    <>
      <script
        dangerouslySetInnerHTML={{
          __html: `
            (function() {
              try {
                var token = localStorage.getItem('baif_hrmis_auth_token');
                if (token) {
                  window.location.replace('/dashboard');
                } else {
                  window.location.replace('/login');
                }
              } catch (e) {
                window.location.replace('/login');
              }
            })();
          `,
        }}
      />
      <noscript>
        <meta httpEquiv="refresh" content="0;url=/login" />
      </noscript>
    </>
  );
}
