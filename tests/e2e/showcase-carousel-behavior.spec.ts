import { expect, type Page } from '@playwright/test';
import { TITLES, expectFeatured, test } from './utils';

/**
 * End-to-end coverage for what visitors of the showcase see and do.
 */

/**
 * Finds the slider link of a featured post.
 *
 * @param page  Page with the showcase.
 * @param title Title of the post.
 */
const slide = ( page: Page, title: string ) =>
	page.getByRole( 'link', { name: `Featuring: ${ title }` } );

/**
 * Makes the page believe that its tab went to the background or came back.
 *
 * @param page   Page to change.
 * @param hidden Whether the tab is hidden.
 */
const setTabHidden = ( page: Page, hidden: boolean ) =>
	page.evaluate( ( value ) => {
		Object.defineProperty( document, 'hidden', {
			configurable: true,
			get: () => value,
		} );
		document.dispatchEvent( new Event( 'visibilitychange' ) );
	}, hidden );

// Time only passes when a test says so. The activation test uses the real clock.
test.beforeEach( async ( { page } ) => {
	await page.clock.install( { time: 0 } );
	await page.clock.pauseAt( 60_000 );
} );

test( 'features each sticky post for four seconds and starts over', async ( {
	page,
	site,
} ) => {
	await page.goto( site.showcaseUrl );
	await expectFeatured( page, TITLES[ 0 ] );

	for ( const [ current, next ] of [
		[ 0, 1 ],
		[ 1, 2 ],
		[ 2, 0 ],
	] ) {
		await page.clock.runFor( 3_999 );
		await expectFeatured( page, TITLES[ current ] );
		await page.clock.runFor( 1 );
		await expectFeatured( page, TITLES[ next ] );
	}
} );

test( 'clicking a slide features its post for a full four seconds', async ( {
	page,
	site,
} ) => {
	await page.goto( site.showcaseUrl );

	// Late in the first slide's time, so that an old timer would cut the clicked one short.
	await page.clock.runFor( 2_500 );
	await slide( page, TITLES[ 2 ] ).click();
	await page.clock.runFor( 3_999 );
	await expectFeatured( page, TITLES[ 2 ] );
	await page.clock.runFor( 1 );
	await expectFeatured( page, TITLES[ 0 ] );
} );

test( 'clicking the current slide keeps its post', async ( {
	page,
	site,
} ) => {
	await page.goto( site.showcaseUrl );
	await slide( page, TITLES[ 0 ] ).click();
	await expectFeatured( page, TITLES[ 0 ] );
} );

test( 'stands still for visitors who prefer reduced motion, but follows clicks', async ( {
	page,
	site,
} ) => {
	await page.emulateMedia( { reducedMotion: 'reduce' } );
	await page.goto( site.showcaseUrl );
	await page.clock.runFor( 4_000 );
	await expectFeatured( page, TITLES[ 0 ] );

	await slide( page, TITLES[ 1 ] ).click();
	await expectFeatured( page, TITLES[ 1 ] );
	await page.clock.runFor( 4_000 );
	await expectFeatured( page, TITLES[ 1 ] );
} );

test( 'pauses while the tab is hidden', async ( { page, site } ) => {
	await page.goto( site.showcaseUrl );
	await setTabHidden( page, true );
	await page.clock.runFor( 4_000 );
	await expectFeatured( page, TITLES[ 0 ] );

	await setTabHidden( page, false );
	await page.clock.runFor( 4_000 );
	await expectFeatured( page, TITLES[ 1 ] );
} );

test( 'pauses while the slider is scrolled out of view', async ( {
	page,
	site,
} ) => {
	const slider = page.locator( '.feature-slider' );

	await page.setViewportSize( { width: 1280, height: 300 } );
	await page.goto( site.showcaseUrl );
	await page.getByRole( 'contentinfo' ).scrollIntoViewIfNeeded();
	await expect( slider ).not.toBeInViewport();
	await page.clock.runFor( 4_000 );
	await expectFeatured( page, TITLES[ 0 ] );

	await slider.scrollIntoViewIfNeeded();
	await expect( slider ).toBeInViewport();
	await page.clock.runFor( 4_000 );
	await expectFeatured( page, TITLES[ 1 ] );
} );

test( 'advances in browsers that can’t tell whether the slider is in view', async ( {
	page,
	site,
} ) => {
	await page.addInitScript( () => {
		delete ( window as any ).IntersectionObserver;
	} );
	await page.goto( site.showcaseUrl );
	await page.clock.runFor( 4_000 );
	await expectFeatured( page, TITLES[ 1 ] );
} );

test.describe( 'with a child theme', () => {
	test.use( { theme: 'showcase-child' } );

	test( 'starts where the theme starts and carries on past a slide without a post', async ( {
		page,
		site,
	} ) => {
		await page.goto( site.showcaseUrl );
		await expectFeatured( page, 'Third story' );
		await page.clock.runFor( 4_000 );
		await expectFeatured( page, 'First story' );
		await page.clock.runFor( 4_000 );
		await expectFeatured( page, 'Second story', [] );
		await page.clock.runFor( 4_000 );
		await expectFeatured( page, 'Third story' );
	} );
} );

test.describe( 'with a single sticky post', () => {
	test.use( { stickyPosts: 1 } );

	test( 'shows the post without a slider', async ( { page, site } ) => {
		const errors: Error[] = [];
		page.on( 'pageerror', ( error ) => errors.push( error ) );

		await page.goto( site.showcaseUrl );

		await expect(
			page.getByRole( 'heading', { name: TITLES[ 0 ] } )
		).toBeVisible();
		await expect( page.locator( '.feature-slider' ) ).toHaveCount( 0 );
		expect( errors ).toEqual( [] );
	} );
} );
