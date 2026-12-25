import { expect, type Page } from '@playwright/test';
import { TITLES, expectFeatured, test } from './utils';

/**
 * End-to-end coverage for where the plugin replaces the theme's slider script.
 */

/**
 * Lists the slider scripts on a page, the plugin's and the theme's.
 *
 * @param page Page to look at.
 */
const sliderScripts = ( page: Page ) =>
	page
		.locator( 'script[src*="showcase"]' )
		.evaluateAll( ( scripts ) =>
			scripts.map( ( script ) =>
				new URL( ( script as HTMLScriptElement ).src ).pathname
					.split( '/' )
					.pop()
			)
		);

test( 'activating the plugin on the Plugins screen sets the showcase in motion', async ( {
	page,
	site,
} ) => {
	const pluginsUrl = '/wp-admin/plugins.php';
	const pluginLink = ( action: string ) =>
		page.getByRole( 'link', {
			name: `${ action } Twenty Eleven Showcase Slider`,
			exact: true,
		} );

	// The login form moves the focus while it is filled in, so sign in without it.
	await page.request.get( '/wp-login.php' );
	const login = await page.request.post( '/wp-login.php', {
		form: { log: 'admin', pwd: 'password', testcookie: '1' },
		maxRedirects: 0,
	} );
	expect( login.status() ).toBe( 302 );

	await page.goto( pluginsUrl );
	await pluginLink( 'Deactivate' ).click();
	await expect( pluginLink( 'Activate' ) ).toBeVisible();

	await page.goto( site.showcaseUrl );
	expect( await sliderScripts( page ) ).toEqual( [ 'showcase.js' ] );

	await page.goto( pluginsUrl );
	await pluginLink( 'Activate' ).click();
	await expect( pluginLink( 'Deactivate' ) ).toBeVisible();

	await page.goto( site.showcaseUrl );
	expect( await sliderScripts( page ) ).toEqual( [
		'twenty-eleven-showcase-slider.min.js',
	] );
	await expectFeatured( page, TITLES[ 1 ] );
} );

test( 'loads nothing on a page without the Showcase template', async ( {
	page,
	site,
} ) => {
	await page.goto( site.plainUrl );
	await expect(
		page.getByRole( 'heading', { name: 'Showcase', exact: true } )
	).toBeVisible();
	expect( await sliderScripts( page ) ).toEqual( [] );
} );

test.describe( 'with another theme', () => {
	test.use( { theme: 'other-theme' } );

	test( 'loads nothing, even on a page that used the showcase', async ( {
		page,
		site,
	} ) => {
		await page.goto( site.showcaseUrl );
		await expect(
			page.getByRole( 'heading', { name: 'Showcase', exact: true } )
		).toBeVisible();
		expect( await sliderScripts( page ) ).toEqual( [] );
	} );
} );
