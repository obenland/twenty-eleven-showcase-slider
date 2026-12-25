import { expect, type Page } from '@playwright/test';
import {
	TITLES,
	expectFeatured,
	expectStillFeatured,
	test,
	waitForOtherVisitorsNextSlide,
	wp,
} from './utils';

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

test( 'features each sticky post for four seconds and starts over', async ( {
	page,
	pageUrl,
} ) => {
	const start = Date.now();

	await page.goto( pageUrl );
	await expectFeatured( page, TITLES[ 0 ] );
	await expectFeatured( page, TITLES[ 1 ] );
	await expectFeatured( page, TITLES[ 2 ] );
	await expectFeatured( page, TITLES[ 0 ] );

	expect( Date.now() - start ).toBeGreaterThan( 11_900 );
} );

test( 'clicking a slide features its post for a full four seconds', async ( {
	page,
	pageUrl,
} ) => {
	await page.goto( pageUrl );

	// Late in the first slide's time, so that an old timer would cut the clicked one short.
	await page.waitForFunction( () => performance.now() > 2_500 );
	const clicked = Date.now();
	await slide( page, TITLES[ 2 ] ).click();
	await expectFeatured( page, TITLES[ 2 ] );
	await expectFeatured( page, TITLES[ 0 ] );

	expect( Date.now() - clicked ).toBeGreaterThan( 3_900 );
} );

test( 'clicking the current slide keeps its post', async ( {
	page,
	pageUrl,
} ) => {
	await page.goto( pageUrl );
	await slide( page, TITLES[ 0 ] ).click();
	await expectFeatured( page, TITLES[ 0 ] );
} );

test( 'stands still for visitors who prefer reduced motion, but follows clicks', async ( {
	page,
	pageUrl,
} ) => {
	await page.emulateMedia( { reducedMotion: 'reduce' } );
	await page.goto( pageUrl );
	await waitForOtherVisitorsNextSlide( page, pageUrl );
	await expectStillFeatured( page, TITLES[ 0 ] );

	await slide( page, TITLES[ 1 ] ).click();
	await expectFeatured( page, TITLES[ 1 ] );
	await waitForOtherVisitorsNextSlide( page, pageUrl );
	await expectStillFeatured( page, TITLES[ 1 ] );
} );

test( 'pauses while the tab is hidden', async ( { page, pageUrl } ) => {
	await page.goto( pageUrl );
	await setTabHidden( page, true );
	await waitForOtherVisitorsNextSlide( page, pageUrl );
	await expectStillFeatured( page, TITLES[ 0 ] );

	await setTabHidden( page, false );
	await expectFeatured( page, TITLES[ 1 ] );
} );

test( 'pauses while the slider is scrolled out of view', async ( {
	page,
	pageUrl,
} ) => {
	const slider = page.locator( '.feature-slider' );

	await page.setViewportSize( { width: 1280, height: 300 } );
	await page.goto( pageUrl );
	await page.getByRole( 'contentinfo' ).scrollIntoViewIfNeeded();
	await expect( slider ).not.toBeInViewport();
	await waitForOtherVisitorsNextSlide( page, pageUrl );
	await expectStillFeatured( page, TITLES[ 0 ] );

	await slider.scrollIntoViewIfNeeded();
	await expectFeatured( page, TITLES[ 1 ] );
} );

test( 'advances in browsers that can’t tell whether the slider is in view', async ( {
	page,
	pageUrl,
} ) => {
	await page.addInitScript( () => {
		delete ( window as any ).IntersectionObserver;
	} );
	await page.goto( pageUrl );
	await expectFeatured( page, TITLES[ 1 ] );
} );

test( 'starts where a child theme starts and carries on past a slide without a post', async ( {
	page,
	pageUrl,
} ) => {
	wp( [ 'theme', 'activate', 'showcase-child' ] );

	await page.goto( pageUrl );
	await expectFeatured( page, 'Third story' );
	await expectFeatured( page, 'First story' );
	await expectFeatured( page, 'Second story', [] );
	await expectFeatured( page, 'Third story' );
} );

test.describe( 'with a single sticky post', () => {
	test.use( { stickyPosts: [ TITLES[ 0 ] ] } );

	test( 'shows the post without a slider', async ( { page, pageUrl } ) => {
		const errors: Error[] = [];
		page.on( 'pageerror', ( error ) => errors.push( error ) );

		await page.goto( pageUrl );

		await expect(
			page.getByRole( 'heading', { name: TITLES[ 0 ] } )
		).toBeVisible();
		await expect( page.locator( '.feature-slider' ) ).toHaveCount( 0 );
		expect( errors ).toEqual( [] );
	} );
} );
