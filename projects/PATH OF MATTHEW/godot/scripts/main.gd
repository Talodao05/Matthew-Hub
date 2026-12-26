extends Node2D

const GAME_VERSION := "v0.2.0"
const WORLD_SIZE := Vector2(2600.0, 1900.0)
const PLAYER_SPEED := 285.0
const ENEMY_COUNT := 15

var player_pos := WORLD_SIZE * 0.5
var move_target := WORLD_SIZE * 0.5
var player_hp := 120.0
var player_max_hp := 120.0
var player_mana := 55.0
var player_max_mana := 55.0
var player_level := 1
var player_xp := 0.0
var player_facing := Vector2.RIGHT
var attack_cooldown := 0.0
var skill_cooldown := 0.0
var invulnerability := 0.0
var potion_count := 3
var kills := 0
var selected_enemy := -1
var enemies: Array[Dictionary] = []
var drops: Array[Dictionary] = []
var particles: Array[Dictionary] = []
var decorations: Array[Dictionary] = []
var camera_offset := Vector2.ZERO
var toast_left := 0.0
var is_paused := false

var hud_level: Label
var hud_hp: ProgressBar
var hud_mana: ProgressBar
var hud_xp: ProgressBar
var hud_stats: Label
var hud_quest: Label
var hud_toast: Label
var hud_skill: Button
var hud_potion: Button
var hud_version: Label

func _ready() -> void:
	get_window().title = "PATH OF MATTHEW — " + GAME_VERSION
	_make_decorations()
	_spawn_initial_enemies()
	_build_hud()
	_update_hud()
	_show_toast("ПЕПЕЛЬНАЯ НИЗИНА · АКТ I")
	queue_redraw()

func _process(delta: float) -> void:
	if is_paused:
		return
	if toast_left > 0.0:
		toast_left -= delta
		if toast_left <= 0.0 and is_instance_valid(hud_toast):
			hud_toast.visible = false
	_update_player(delta)
	_update_enemies(delta)
	_update_drops(delta)
	_update_particles(delta)
	var view_size := get_viewport_rect().size
	camera_offset = player_pos - view_size * 0.5
	camera_offset.x = clampf(camera_offset.x, 0.0, maxf(0.0, WORLD_SIZE.x - view_size.x))
	camera_offset.y = clampf(camera_offset.y, 0.0, maxf(0.0, WORLD_SIZE.y - view_size.y))
	_update_hud()
	queue_redraw()

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton and event.pressed:
		var world_mouse: Vector2 = event.position + camera_offset
		if event.button_index == MOUSE_BUTTON_LEFT:
			_handle_world_click(world_mouse)
		elif event.button_index == MOUSE_BUTTON_RIGHT:
			selected_enemy = -1
			move_target = _clamp_world(world_mouse)
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_Q:
				_use_whirlwind()
			KEY_1:
				_use_potion()
			KEY_ESCAPE:
				is_paused = not is_paused
				_show_toast("ПАУЗА" if is_paused else "ВОЗВРАЩЕНИЕ В ИГРУ")

func _handle_world_click(world_mouse: Vector2) -> void:
	var found := -1
	var best_distance := 42.0
	for i in range(enemies.size()):
		var distance: float = enemies[i].pos.distance_to(world_mouse)
		if distance < best_distance:
			best_distance = distance
			found = i
	if found >= 0:
		selected_enemy = found
		move_target = enemies[found].pos
	else:
		selected_enemy = -1
		move_target = _clamp_world(world_mouse)

func _update_player(delta: float) -> void:
	attack_cooldown = maxf(0.0, attack_cooldown - delta)
	skill_cooldown = maxf(0.0, skill_cooldown - delta)
	invulnerability = maxf(0.0, invulnerability - delta)

	if selected_enemy >= 0 and selected_enemy < enemies.size():
		move_target = enemies[selected_enemy].pos
		var target_distance: float = player_pos.distance_to(move_target)
		if target_distance <= 62.0:
			if attack_cooldown <= 0.0:
				_basic_attack()
			return
	else:
		selected_enemy = -1

	var direction := move_target - player_pos
	if direction.length() > 5.0:
		player_facing = direction.normalized()
		player_pos += player_facing * PLAYER_SPEED * delta
		player_pos = _clamp_world(player_pos)

func _update_enemies(delta: float) -> void:
	for i in range(enemies.size() - 1, -1, -1):
		var enemy: Dictionary = enemies[i]
		enemy.attack_timer = maxf(0.0, float(enemy.attack_timer) - delta)
		enemy.hit_flash = maxf(0.0, float(enemy.hit_flash) - delta)
		var to_player: Vector2 = player_pos - enemy.pos
		var distance := to_player.length()
		if distance > 37.0:
			enemy.pos += to_player.normalized() * float(enemy.speed) * delta
		elif enemy.attack_timer <= 0.0 and invulnerability <= 0.0:
			player_hp = maxf(0.0, player_hp - float(enemy.damage))
			invulnerability = 0.55
			enemy.attack_timer = 1.15
			_spawn_burst(player_pos, Color("#b84e43"), 7)
			if player_hp <= 0.0:
				_respawn_player()
		enemies[i] = enemy

func _update_drops(delta: float) -> void:
	for i in range(drops.size() - 1, -1, -1):
		var drop: Dictionary = drops[i]
		drop.life = float(drop.life) - delta
		if player_pos.distance_to(drop.pos) < 34.0:
			player_mana = minf(player_max_mana, player_mana + 12.0)
			_show_toast("ОСКОЛОК МАНЫ +12")
			drop.life = 0.0
		if float(drop.life) <= 0.0:
			drops.remove_at(i)
		else:
			drops[i] = drop

func _update_particles(delta: float) -> void:
	for i in range(particles.size() - 1, -1, -1):
		var particle: Dictionary = particles[i]
		particle.life = float(particle.life) - delta
		particle.pos += particle.velocity * delta
		if float(particle.life) <= 0.0:
			particles.remove_at(i)
		else:
			particles[i] = particle

func _basic_attack() -> void:
	if attack_cooldown > 0.0:
		return
	attack_cooldown = 0.48
	var target_index := selected_enemy
	if target_index < 0 or target_index >= enemies.size():
		return
	var enemy: Dictionary = enemies[target_index]
	var damage := 34.0
	enemy.hp = float(enemy.hp) - damage
	enemy.hit_flash = 0.16
	_spawn_burst(enemy.pos, Color("#d9bc87"), 8)
	if float(enemy.hp) <= 0.0:
		_kill_enemy(target_index)
	else:
		enemies[target_index] = enemy

func _use_whirlwind() -> void:
	if skill_cooldown > 0.0:
		_show_toast("УМЕНИЕ ЕЩЁ НЕ ГОТОВО")
		return
	if player_mana < 16.0:
		_show_toast("НЕДОСТАТОЧНО МАНЫ")
		return
	player_mana -= 16.0
	skill_cooldown = 3.8
	_show_toast("ВИХРЬ ПЕПЛА")
	_spawn_burst(player_pos, Color("#d5b477"), 34)
	for i in range(enemies.size() - 1, -1, -1):
		if player_pos.distance_to(enemies[i].pos) <= 142.0:
			var enemy: Dictionary = enemies[i]
			enemy.hp = float(enemy.hp) - 58.0
			enemy.hit_flash = 0.2
			if float(enemy.hp) <= 0.0:
				_kill_enemy(i)
			else:
				enemies[i] = enemy

func _use_potion() -> void:
	if potion_count <= 0:
		_show_toast("ЗЕЛЬЯ ЗАКОНЧИЛИСЬ")
		return
	if player_hp >= player_max_hp:
		_show_toast("ЖИЗНЬ УЖЕ ПОЛНАЯ")
		return
	potion_count -= 1
	player_hp = minf(player_max_hp, player_hp + 48.0)
	_show_toast("ЗДОРОВЬЕ ВОССТАНОВЛЕНО")
	_update_hud()

func _kill_enemy(index: int) -> void:
	if index < 0 or index >= enemies.size():
		return
	var dead: Dictionary = enemies[index]
	_spawn_burst(dead.pos, Color("#a34d42"), 18)
	if randf() < 0.42:
		drops.append({"pos": dead.pos, "life": 16.0})
	enemies.remove_at(index)
	kills += 1
	selected_enemy = -1
	_gain_xp(22.0)
	if kills % 5 == 0:
		_show_toast("ПЕПЕЛЬНАЯ ТВАРЬ УНИЧТОЖЕНА")
	if enemies.size() < ENEMY_COUNT:
		_spawn_enemy()

func _gain_xp(amount: float) -> void:
	player_xp += amount
	var required := float(player_level * 90)
	if player_xp >= required:
		player_xp -= required
		player_level += 1
		player_max_hp += 14.0
		player_max_mana += 6.0
		player_hp = player_max_hp
		player_mana = player_max_mana
		_show_toast("НОВЫЙ УРОВЕНЬ · %d" % player_level)

func _respawn_player() -> void:
	player_hp = player_max_hp
	player_mana = player_max_mana
	player_pos = WORLD_SIZE * 0.5
	move_target = player_pos
	selected_enemy = -1
	_show_toast("ТЫ ПАЛ. ПЕПЕЛ ВОЗВРАЩАЕТ ТЕБЯ.")

func _spawn_initial_enemies() -> void:
	for i in range(ENEMY_COUNT):
		_spawn_enemy()

func _spawn_enemy() -> void:
	var angle := randf() * TAU
	var distance := randf_range(250.0, 620.0)
	var pos := _clamp_world(player_pos + Vector2(cos(angle), sin(angle)) * distance)
	enemies.append({
		"pos": pos,
		"hp": 82.0,
		"max_hp": 82.0,
		"speed": randf_range(54.0, 78.0),
		"damage": 8.0,
		"attack_timer": randf_range(0.2, 1.1),
		"hit_flash": 0.0,
		"seed": randf() * 10.0
	})

func _make_decorations() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 8042026
	for i in range(95):
		decorations.append({
			"pos": Vector2(rng.randf_range(35.0, WORLD_SIZE.x - 35.0), rng.randf_range(35.0, WORLD_SIZE.y - 35.0)),
			"kind": rng.randi_range(0, 2),
			"scale": rng.randf_range(0.65, 1.35)
		})

func _clamp_world(point: Vector2) -> Vector2:
	return Vector2(clampf(point.x, 25.0, WORLD_SIZE.x - 25.0), clampf(point.y, 25.0, WORLD_SIZE.y - 25.0))

func _spawn_burst(at: Vector2, color: Color, count: int) -> void:
	for i in range(count):
		var angle := randf() * TAU
		var speed := randf_range(35.0, 155.0)
		particles.append({
			"pos": at,
			"velocity": Vector2(cos(angle), sin(angle)) * speed,
			"life": randf_range(0.22, 0.55),
			"max_life": 0.55,
			"color": color,
			"size": randf_range(1.8, 4.0)
		})

func _show_toast(message: String) -> void:
	if is_instance_valid(hud_toast):
		hud_toast.text = message
		hud_toast.visible = true
		toast_left = 2.0

func _build_hud() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	var root := Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(root)

	var left_panel := PanelContainer.new()
	left_panel.position = Vector2(22, 22)
	left_panel.custom_minimum_size = Vector2(270, 154)
	root.add_child(left_panel)
	var left_box := VBoxContainer.new()
	left_box.add_theme_constant_override("separation", 7)
	left_panel.add_child(left_box)

	hud_level = Label.new()
	hud_level.add_theme_font_size_override("font_size", 17)
	hud_level.add_theme_color_override("font_color", Color("#e4d0aa"))
	left_box.add_child(hud_level)
	hud_hp = _make_bar(Color("#b64b43"))
	left_box.add_child(_make_caption("ЖИЗНЬ"))
	left_box.add_child(hud_hp)
	hud_mana = _make_bar(Color("#4c91b8"))
	left_box.add_child(_make_caption("МАНА"))
	left_box.add_child(hud_mana)
	hud_xp = _make_bar(Color("#c5a56d"))
	left_box.add_child(_make_caption("ОПЫТ"))
	left_box.add_child(hud_xp)
	hud_stats = Label.new()
	hud_stats.add_theme_font_size_override("font_size", 11)
	hud_stats.add_theme_color_override("font_color", Color("#b8b1a5"))
	left_box.add_child(hud_stats)

	var quest_panel := PanelContainer.new()
	quest_panel.anchor_left = 1.0
	quest_panel.anchor_right = 1.0
	quest_panel.offset_left = -292
	quest_panel.offset_right = -22
	quest_panel.offset_top = 22
	quest_panel.offset_bottom = 110
	root.add_child(quest_panel)
	var quest_box := VBoxContainer.new()
	quest_panel.add_child(quest_box)
	var quest_title := Label.new()
	quest_title.text = "ТЕКУЩЕЕ ЗАДАНИЕ"
	quest_title.add_theme_color_override("font_color", Color("#c9a66e"))
	quest_title.add_theme_font_size_override("font_size", 10)
	quest_box.add_child(quest_title)
	hud_quest = Label.new()
	hud_quest.add_theme_font_size_override("font_size", 13)
	quest_box.add_child(hud_quest)

	var bottom := PanelContainer.new()
	bottom.anchor_left = 0.5
	bottom.anchor_right = 0.5
	bottom.anchor_top = 1.0
	bottom.anchor_bottom = 1.0
	bottom.offset_left = -205
	bottom.offset_right = 205
	bottom.offset_top = -86
	bottom.offset_bottom = -18
	root.add_child(bottom)
	var row := HBoxContainer.new()
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 10)
	bottom.add_child(row)
	var attack_label := Label.new()
	attack_label.text = "ЛКМ · УДАР"
	attack_label.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(attack_label)
	hud_skill = Button.new()
	hud_skill.text = "✦  Вихрь [Q]"
	hud_skill.custom_minimum_size = Vector2(118, 42)
	hud_skill.pressed.connect(_use_whirlwind)
	row.add_child(hud_skill)
	hud_potion = Button.new()
	hud_potion.text = "Зелье [1]"
	hud_potion.custom_minimum_size = Vector2(92, 42)
	hud_potion.pressed.connect(_use_potion)
	row.add_child(hud_potion)

	hud_toast = Label.new()
	hud_toast.anchor_left = 0.5
	hud_toast.anchor_right = 0.5
	hud_toast.anchor_top = 0.25
	hud_toast.anchor_bottom = 0.25
	hud_toast.offset_left = -230
	hud_toast.offset_right = 230
	hud_toast.offset_top = 0
	hud_toast.offset_bottom = 38
	hud_toast.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	hud_toast.add_theme_font_size_override("font_size", 15)
	hud_toast.add_theme_color_override("font_color", Color("#e5c78f"))
	root.add_child(hud_toast)

	hud_version = Label.new()
	hud_version.anchor_left = 1.0
	hud_version.anchor_right = 1.0
	hud_version.anchor_top = 1.0
	hud_version.anchor_bottom = 1.0
	hud_version.offset_left = -130
	hud_version.offset_right = -18
	hud_version.offset_top = -32
	hud_version.offset_bottom = -10
	hud_version.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	hud_version.text = GAME_VERSION
	hud_version.add_theme_color_override("font_color", Color("#77736b"))
	hud_version.add_theme_font_size_override("font_size", 10)
	root.add_child(hud_version)

func _make_caption(text_value: String) -> Label:
	var label := Label.new()
	label.text = text_value
	label.add_theme_font_size_override("font_size", 9)
	label.add_theme_color_override("font_color", Color("#b5aa99"))
	return label

func _make_bar(fill_color: Color) -> ProgressBar:
	var bar := ProgressBar.new()
	bar.custom_minimum_size = Vector2(0, 10)
	bar.max_value = 100.0
	bar.value = 100.0
	bar.show_percentage = false
	var background := StyleBoxFlat.new()
	background.bg_color = Color("#292a29")
	background.set_corner_radius_all(3)
	var fill := StyleBoxFlat.new()
	fill.bg_color = fill_color
	fill.set_corner_radius_all(3)
	bar.add_theme_stylebox_override("background", background)
	bar.add_theme_stylebox_override("fill", fill)
	return bar

func _update_hud() -> void:
	if not is_instance_valid(hud_level):
		return
	hud_level.text = "ИЗГНАННИК  ·  УРОВЕНЬ %d" % player_level
	hud_hp.value = player_hp / player_max_hp * 100.0
	hud_mana.value = player_mana / player_max_mana * 100.0
	hud_xp.value = player_xp / float(player_level * 90) * 100.0
	hud_stats.text = "Убийства: %d     Зелья: %d" % [kills, potion_count]
	hud_quest.text = "Очистить низину\nУничтожено тварей: %d" % kills
	hud_skill.disabled = skill_cooldown > 0.0 or player_mana < 16.0
	hud_potion.disabled = potion_count <= 0 or player_hp >= player_max_hp

func _draw() -> void:
	var screen := get_viewport_rect().size
	draw_rect(Rect2(Vector2.ZERO, screen), Color("#24251f"))
	draw_set_transform(-camera_offset, 0.0, Vector2.ONE)
	_draw_ground()
	_draw_decorations()
	for drop in drops:
		_draw_drop(drop.pos)
	for i in range(enemies.size()):
		_draw_enemy(enemies[i], i == selected_enemy)
	_draw_player()
	for particle in particles:
		var alpha: float = clampf(float(particle.life) / float(particle.max_life), 0.0, 1.0)
		var color: Color = particle.color
		color.a = alpha
		draw_circle(particle.pos, float(particle.size), color)
	draw_set_transform(Vector2.ZERO)

func _draw_ground() -> void:
	var start_x := int(floor(camera_offset.x / 110.0)) - 2
	var end_x := int(ceil((camera_offset.x + get_viewport_rect().size.x) / 110.0)) + 2
	var start_y := int(floor(camera_offset.y / 64.0)) - 2
	var end_y := int(ceil((camera_offset.y + get_viewport_rect().size.y) / 64.0)) + 2
	for x in range(start_x, end_x):
		for y in range(start_y, end_y):
			var center := Vector2(float(x) * 110.0, float(y) * 64.0)
			var shade := 0.0 if (x + y) % 2 == 0 else 0.018
			var color := Color(0.145 + shade, 0.15 + shade, 0.135 + shade)
			var points := PackedVector2Array([
				center + Vector2(55, 0), center + Vector2(110, 32),
				center + Vector2(55, 64), center + Vector2(0, 32)
			])
			draw_colored_polygon(points, color)
			var outline := points.duplicate()
			outline.append(points[0])
			draw_polyline(outline, Color("#303129"), 1.0)

func _draw_decorations() -> void:
	for decor in decorations:
		var pos: Vector2 = decor.pos
		if pos.x < camera_offset.x - 80 or pos.x > camera_offset.x + get_viewport_rect().size.x + 80:
			continue
		if pos.y < camera_offset.y - 80 or pos.y > camera_offset.y + get_viewport_rect().size.y + 80:
			continue
		var scale_value: float = decor.scale
		if int(decor.kind) == 0:
			draw_ellipse_shadow(pos + Vector2(12, 12), Vector2(20, 8) * scale_value)
			draw_line(pos, pos + Vector2(-7, -36) * scale_value, Color("#39362e"), 5.0 * scale_value)
			draw_line(pos + Vector2(-5, -20) * scale_value, pos + Vector2(-24, -36) * scale_value, Color("#39362e"), 3.0 * scale_value)
			draw_line(pos + Vector2(-2, -24) * scale_value, pos + Vector2(18, -42) * scale_value, Color("#39362e"), 3.0 * scale_value)
		elif int(decor.kind) == 1:
			draw_ellipse_shadow(pos + Vector2(5, 8), Vector2(19, 8) * scale_value)
			draw_circle(pos, 12.0 * scale_value, Color("#393a32"))
			draw_arc(pos, 12.0 * scale_value, 0.2, 2.8, 18, Color("#555347"), 2.0)
		else:
			draw_line(pos, pos + Vector2(14, -7) * scale_value, Color("#4b493e"), 4.0 * scale_value)
			draw_line(pos + Vector2(7, -4) * scale_value, pos + Vector2(2, -18) * scale_value, Color("#4b493e"), 3.0 * scale_value)

func draw_ellipse_shadow(center: Vector2, radius: Vector2) -> void:
	var points := _ellipse_points(radius.x, radius.y)
	for i in range(points.size()):
		points[i] += center
	draw_colored_polygon(points, Color("#11130f88"))

func _ellipse_points(rx: float, ry: float) -> PackedVector2Array:
	var points := PackedVector2Array()
	for i in range(20):
		var angle := TAU * float(i) / 20.0
		points.append(Vector2(cos(angle) * rx, sin(angle) * ry))
	return points

func _draw_enemy(enemy: Dictionary, selected: bool) -> void:
	var pos: Vector2 = enemy.pos
	draw_ellipse_shadow(pos + Vector2(0, 13), Vector2(19, 8))
	if selected:
		draw_arc(pos + Vector2(0, 7), 25.0, 0.0, TAU, 36, Color("#c5a36c"), 2.0)
	var body_color := Color("#d3b78c") if float(enemy.hit_flash) > 0.0 else Color("#6e6253")
	draw_circle(pos + Vector2(0, -4), 14.0, body_color)
	draw_colored_polygon(PackedVector2Array([pos + Vector2(-13, 2), pos + Vector2(-18, 20), pos + Vector2(0, 26), pos + Vector2(17, 17), pos + Vector2(12, 2)]), Color("#302a25"))
	draw_circle(pos + Vector2(-5, -6), 2.0, Color("#d66b4e"))
	draw_circle(pos + Vector2(5, -6), 2.0, Color("#d66b4e"))
	if selected or float(enemy.hp) < float(enemy.max_hp):
		draw_rect(Rect2(pos + Vector2(-19, -28), Vector2(38, 4)), Color("#171715"))
		draw_rect(Rect2(pos + Vector2(-19, -28), Vector2(38.0 * float(enemy.hp) / float(enemy.max_hp), 4)), Color("#b84e43"))

func _draw_player() -> void:
	var flash := invulnerability > 0.0
	var pos := player_pos
	draw_ellipse_shadow(pos + Vector2(0, 13), Vector2(20, 9))
	draw_colored_polygon(PackedVector2Array([
		pos + Vector2(-14, -2), pos + Vector2(-19, 22),
		pos + Vector2(0, 30), pos + Vector2(18, 20), pos + Vector2(13, -2)
	]), Color("#29282a"))
	draw_circle(pos + Vector2(0, -7), 13.0, Color("#e0c49a") if flash else Color("#b99a6c"))
	draw_arc(pos + Vector2(0, -7), 13.0, PI, TAU, 20, Color("#493a2a"), 4.0)
	draw_line(pos + Vector2(4, 1), pos + player_facing * 34.0 + Vector2(4, 1), Color("#d9c18e"), 3.0)
	draw_circle(pos + player_facing * 34.0 + Vector2(4, 1), 3.0, Color("#e8d7b0"))

func _draw_drop(pos: Vector2) -> void:
	draw_circle(pos, 10.0, Color("#3b7893"))
	draw_colored_polygon(PackedVector2Array([pos + Vector2(0, -9), pos + Vector2(7, 0), pos + Vector2(0, 9), pos + Vector2(-7, 0)]), Color("#79c0df"))
	draw_circle(pos + Vector2(-2, -2), 2.0, Color("#d7f2ff"))
