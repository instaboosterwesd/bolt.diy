import type { LoaderFunction } from 'react-router';

/* Provider keys belong to the admin and are never sent to a browser. */
export const loader: LoaderFunction = async () => Response.json({}, { headers: { 'Cache-Control': 'no-store' } });
