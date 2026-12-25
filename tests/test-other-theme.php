<?php
/**
 * Tests for the plugin on any theme but Twenty Eleven.
 *
 * @package Twenty Eleven Showcase Slider
 */

declare( strict_types = 1 );

/**
 * Tests that other themes are left alone.
 */
class Test_Other_Theme extends WP_UnitTestCase {

	/**
	 * A page that still has the Showcase template after a theme switch doesn't get the script.
	 */
	public function test_does_not_load_script(): void {
		$page_id = self::factory()->post->create(
			array(
				'post_type'  => 'page',
				'meta_input' => array( '_wp_page_template' => 'showcase.php' ),
			)
		);

		$this->go_to( get_permalink( $page_id ) );
		do_action( 'wp_enqueue_scripts' );

		$this->assertTrue( is_page_template( 'showcase.php' ) );
		$this->assertFalse( wp_script_is( 'twenty-eleven-showcase-slider', 'registered' ) );
		$this->assertFalse( wp_script_is( 'twenty-eleven-showcase-slider' ) );
	}
}
