import { expect, type Page } from '@playwright/test';
import { TITLES, expectFeatured, test, wp } from './utils';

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
	pageUrl,
} ) => {
	const pluginsUrl = '/wp-admin/plugins.php';
	const pluginLink = ( action: string ) =>
		page.getByRole( 'link', {
			name: `${ action } Twenty Eleven Showcase Slider`,
			exact: true,
		} );

	wp( [ 'plugin', 'deactivate', 'twenty-eleven-showcase-slider' ] );

	try {
		await page.goto( pageUrl );
		expect( await sliderScripts( page ) ).toEqual( [ 'showcase.js' ] );

		await page.goto( pluginsUrl );
		await page.getByLabel( 'Username or Email Address' ).fill( 'admin' );
		await page.getByLabel( 'Password', { exact: true } ).fill( 'password' );
		await page.getByRole( 'button', { name: 'Log In' } ).click();
		await pluginLink( 'Activate' ).click();
		await expect( pluginLink( 'Deactivate' ) ).toBeVisible();

		await page.goto( pageUrl );
		expect( await sliderScripts( page ) ).toEqual( [
			'twenty-eleven-showcase-slider.min.js',
		] );
		await expectFeatured( page, TITLES[ 1 ] );
	} finally {
		wp( [ 'plugin', 'activate', 'twenty-eleven-showcase-slider' ] );
	}
} );

test( 'loads nothing with another theme, even on a page that used the showcase', async ( {
	page,
	pageUrl,
} ) => {
	wp( [ 'theme', 'activate', 'other-theme' ] );

	await page.goto( pageUrl );
	await expect(
		page.getByRole( 'heading', { name: 'Showcase', exact: true } )
	).toBeVisible();
	expect( await sliderScripts( page ) ).toEqual( [] );
} );

test.describe( 'on a page without the Showcase template', () => {
	test.use( { template: 'default' } );

	test( 'loads nothing', async ( { page, pageUrl } ) => {
		await page.goto( pageUrl );
		await expect(
			page.getByRole( 'heading', { name: 'Showcase', exact: true } )
		).toBeVisible();
		expect( await sliderScripts( page ) ).toEqual( [] );
	} );
} );
