<?php
/**
 * Tests for the plugin on Twenty Eleven.
 *
 * @package Twenty Eleven Showcase Slider
 */

declare( strict_types = 1 );

/**
 * Tests which script visitors get while Twenty Eleven is active.
 */
class Test_Showcase_Slider extends WP_UnitTestCase {

	/**
	 * Empties the script queue, which outlives a test.
	 */
	public function tear_down(): void {
		wp_dequeue_script( 'twenty-eleven-showcase-slider' );
		wp_dequeue_script( 'twentyeleven-showcase' );

		parent::tear_down();
	}

	/**
	 * The readable script is offered in the footer, with the plugin version for cache busting.
	 */
	public function test_registers_script_with_plugin_version(): void {
		$plugin_file = dirname( __DIR__ ) . '/twenty-eleven-showcase-slider.php';
		$script      = wp_scripts()->registered['twenty-eleven-showcase-slider'];

		$this->assertSame( plugins_url( 'js/twenty-eleven-showcase-slider.js', $plugin_file ), $script->src );
		$this->assertSame( get_plugin_data( $plugin_file )['Version'], $script->ver );
		$this->assertSame( 1, $script->extra['group'] );
	}

	/**
	 * Only pages with the Showcase template trade the theme's script for the plugin's.
	 *
	 * @dataProvider data_page_templates
	 *
	 * @param string $template        Page template.
	 * @param string $expected_script Handle of the script that visitors should get.
	 * @param string $replaced_script Handle of the script that they should not get.
	 */
	public function test_page_template_decides_script( string $template, string $expected_script, string $replaced_script ): void {
		$page_id = self::factory()->post->create(
			array(
				'post_type'  => 'page',
				'meta_input' => array( '_wp_page_template' => $template ),
			)
		);

		$this->go_to( get_permalink( $page_id ) );
		wp_enqueue_script( 'twentyeleven-showcase', get_template_directory_uri() . '/js/showcase.js', array(), '1', false );
		do_action( 'wp_enqueue_scripts' );

		$this->assertTrue( wp_script_is( $expected_script ) );
		$this->assertFalse( wp_script_is( $replaced_script ) );
	}

	/**
	 * Page templates and the script each of them should load.
	 *
	 * @return array[]
	 */
	public function data_page_templates(): array {
		return array(
			'showcase' => array( 'showcase.php', 'twenty-eleven-showcase-slider', 'twentyeleven-showcase' ),
			'sidebar'  => array( 'sidebar-page.php', 'twentyeleven-showcase', 'twenty-eleven-showcase-slider' ),
		);
	}
}
