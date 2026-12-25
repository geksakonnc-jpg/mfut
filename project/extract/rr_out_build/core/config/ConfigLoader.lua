-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
local _luau = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau")
local objectKeys = _luau.objectKeys
local isArray = _luau.isArray
-- core/config/ConfigLoader.ts — разбор, валидация и выборка конфигурации МУТАНГОЛ (M02).
-- Чистые функции без Node IO: bundle (12 JSON) передаёт адаптер (tests/ или tools/loadConfigBundle.ts).
--* Ожидаемое число файлов в manifest.order (Controls, physics, surfaces, player, match, weather, stadiums, feature_flags, gameplay, mutations, ball_registry, schema_meta). 
local MANIFEST_FILE_COUNT = 12
--* Число действий в профиле клавиатуры standard (Controls.json, профиль standard.keyboard). 
local STANDARD_KEYBOARD_ACTION_COUNT = 84
local function asObj(v)
	local _v = v
	return if type(_v) == "table" then v else {}
end
local function num(v, fallback)
	local _v = v
	local _condition = type(_v) == "number"
	if _condition then
		_condition = math.isfinite(v)
	end
	return if _condition then v else fallback
end
local function str(v, fallback)
	local _v = v
	return if type(_v) == "string" then v else fallback
end
local function readPhysics(b)
	local p = asObj(b["physics.json"])
	local ball = asObj(p.ball)
	local aero = asObj(p.aero)
	local kn = asObj(aero.knuckle)
	local golden = asObj(asObj(p.golden).shot_28ms_10deg)
	local cdTable = {}
	local rawCd = if isArray(aero.Cd_table) then (aero.Cd_table) else {}
	for _, row in rawCd do
		if isArray(row) and #row >= 2 then
			local _arg0 = { num(row[1], 0), num(row[2], 0) }
			table.insert(cdTable, _arg0)
		end
	end
	local bpRaw = asObj(p.ball_presets)
	local ballPresets = {}
	for _, k in objectKeys(bpRaw) do
		local bp = asObj(bpRaw[k])
		local _object = {
			e5_mult = num(bp.e5_mult, 1),
			R = num(bp.R, 0.11),
		}
		local _arg0 = bp.note
		for _k, _v in (if type(_arg0) == "string" then {
			note = bp.note,
		} else {}) do
			_object[_k] = _v
		end
		ballPresets[k] = _object
	end
	return {
		fixed_dt = num(p.fixed_dt, 1 / 60),
		ball_substeps = num(p.ball_substeps, 2),
		ball_substeps_fast = num(p.ball_substeps_fast, 3),
		ball_substeps_fast_speed = num(p.ball_substeps_fast_speed, 20),
		sleep_speed = num(p.sleep_speed, 0.15),
		sleep_ticks = num(p.sleep_ticks, 30),
		bounce_threshold = num(p.bounce_threshold, 0.5),
		ball_presets = ballPresets,
		ball = {
			R = num(ball.R, 0.11),
			m = num(ball.m, 0.43),
			I = num(ball.I, 0.0035),
			A = num(ball.A, 0.03801),
			rho = num(ball.rho, 1.2),
			g = num(ball.g, 9.81),
			k_aero = num(ball.k_aero, 0.053),
			k_omega = num(ball.k_omega, 0.15),
			max_speed = num(ball.max_speed, 36),
		},
		aero = {
			Cd_table = cdTable,
			Cd_vc = num(aero.Cd_vc, 15),
			Cd_vs = num(aero.Cd_vs, 1.5),
			Cd_spin_b = num(aero.Cd_spin_b, 0.5),
			Cl_max = num(aero.Cl_max, 0.42),
			Cl_c = num(aero.Cl_c, 1.15),
			Cl_p = num(aero.Cl_p, 0.83),
			knuckle = {
				v_min = num(kn.v_min, 26),
				omega_max = num(kn.omega_max, 2.5),
				force_N = num(kn.force_N, 2.8),
				freq_hz = num(kn.freq_hz, 0.3),
				enabled = kn.enabled == true,
			},
		},
		golden = {
			shot_28ms_10deg = {
				v0 = num(golden.v0, 28),
				angle_deg = num(golden.angle_deg, 10),
				R = num(golden.R, 27.334),
				H = num(golden.H, 1.205),
				T = num(golden.T, 0.991),
				tick = num(golden.tick, 59),
			},
		},
	}
end
local function readSurfaces(b)
	local s = asObj(b["surfaces.json"])
	local raw = asObj(s.surfaces)
	local surfaces = {}
	for _, key in objectKeys(raw) do
		local v = asObj(raw[key])
		surfaces[key] = {
			e5 = num(v.e5, 0),
			e_c = num(v.e_c, 0),
			mu = num(v.mu, 0),
			mu_r = num(v.mu_r, 0),
			a_roll = num(v.a_roll, 0),
		}
	end
	return {
		bounce_threshold = num(s.bounce_threshold, 0.5),
		e_min = num(s.e_min, 0.4),
		net_tangent_damp = num(s.net_tangent_damp, 0.3),
		surfaces = surfaces,
	}
end
local function readPlayer(b)
	local p = asObj(b["player.json"])
	local col = asObj(p.collider)
	local ref = asObj(p._reference_defaults)
	local kick = asObj(ref.kick)
	local _object = {
		mass = num(p.mass, 70),
		gk_mass = num(p.gk_mass, 75),
		collider = {
			shape = str(col.shape, "cylinder"),
			r = num(col.r, 0.32),
			height = num(col.height, 1.8),
			half = num(col.half, 0.9),
			shoulder = num(col.shoulder, 0.35),
		},
	}
	local _left = "_reference_defaults"
	local _object_1 = {}
	local _left_1 = "kick"
	local _object_2 = {
		u_foot = str(kick.u_foot, ""),
		v_ball_mult = num(kick.v_ball_mult, 1.24),
		v_ball_max = num(kick.v_ball_max, 36),
	}
	for _k, _v in kick do
		_object_2[_k] = _v
	end
	_object_1[_left_1] = _object_2
	_object[_left] = _object_1
	for _k, _v in p do
		_object[_k] = _v
	end
	return _object
end
--* R3.2: блок match.restart (ключи R2) с дефолтами. 
local function readRestart(m)
	local r = asObj(m.restart)
	local distRaw = asObj(r.dist_m)
	local dist = {}
	for _, k in objectKeys(distRaw) do
		dist[k] = num(distRaw[k], 0)
	end
	local wallRaw = asObj(r.wall_dist_m)
	local wall = {}
	for _, k in objectKeys(wallRaw) do
		wall[k] = num(wallRaw[k], 0)
	end
	local typeRaw = asObj(r.type)
	local typ = {}
	for _, k in objectKeys(typeRaw) do
		typ[k] = str(typeRaw[k], "corner_or_goal_kick")
	end
	return {
		kickoffTeam = str(r.kickoff_team, "conceding"),
		initialKickoffTeam = str(r.initial_kickoff_team, "seed_alternating"),
		retreat = str(r.retreat, "own_half"),
		dist_m = dist,
		wall_dist_m = wall,
		type = typ,
	}
end
local function readMatch(b)
	local m = asObj(b["match.json"])
	local f = asObj(m.field)
	local g = asObj(m.goal)
	local formats = {}
	local rawFormats = asObj(m.formats)
	for _, key in objectKeys(rawFormats) do
		local v = asObj(rawFormats[key])
		local field = if isArray(v.field) then (v.field) else { 60, 40 }
		local goal = if isArray(v.goal) then (v.goal) else { 5, 2 }
		local pb = if isArray(v.penalty_box) then (v.penalty_box) else { 12, 8 }
		local fu = if isArray(v.formation_uv) then (v.formation_uv) else {}
		local formation = {}
		for _1, row in fu do
			local r = asObj(row)
			local _arg0 = {
				slot = num(r.slot, 0),
				role = str(r.role, ""),
				u = num(r.u, 0),
				v = num(r.v, 0),
			}
			table.insert(formation, _arg0)
		end
		formats[key] = {
			outfield_players = num(v.outfield_players, 3),
			total_per_team = num(v.total_per_team, 4),
			field = { num(field[1], 60), num(field[2], 40) },
			goal = { num(goal[1], 5), num(goal[2], 2) },
			penalty_box = { num(pb[1], 12), num(pb[2], 8) },
			penalty_spot = num(v.penalty_spot, 9),
			offside = v.offside == true,
			ball_preset = str(v.ball_preset, "standard"),
			default_rule_set = str(v.default_rule_set, ""),
			formation_uv = formation,
			post_r = num(v.post_r, num(g.post_r, 0.06)),
		}
	end
	local rulePresets = {}
	local rawPresets = asObj(m.rule_set_presets)
	for _, key in objectKeys(rawPresets) do
		rulePresets[key] = asObj(rawPresets[key])
	end
	local _object = {}
	local _left = "field"
	local _object_1 = {
		length = num(f.length, 60),
		width = num(f.width, 40),
		half_x = num(f.half_x, 30),
		half_z = num(f.half_z, 20),
		has_perimeter_boards = f.has_perimeter_boards == true,
	}
	local _arg0 = f.boards_offset_x
	for _k, _v in (if type(_arg0) == "number" then {
		boards_offset_x = f.boards_offset_x,
	} else {}) do
		_object_1[_k] = _v
	end
	local _arg0_1 = f.boards_offset_z
	for _k, _v in (if type(_arg0_1) == "number" then {
		boards_offset_z = f.boards_offset_z,
	} else {}) do
		_object_1[_k] = _v
	end
	local _arg0_2 = f.boards_height
	for _k, _v in (if type(_arg0_2) == "number" then {
		boards_height = f.boards_height,
	} else {}) do
		_object_1[_k] = _v
	end
	for _k, _v in f do
		_object_1[_k] = _v
	end
	_object_1.corner_flags = f.corner_flags ~= false
	_object[_left] = _object_1
	_object.goal = {
		width = num(g.width, 5),
		height = num(g.height, 2),
		half_width = num(g.half_width, 2.5),
		post_r = num(g.post_r, 0.06),
		line_x = num(g.line_x, 30),
		depth_x = num(g.depth_x, 1.8),
		net_depth = num(g.net_depth, 1.0),
	}
	_object.formats = formats
	_object.rule_set = str(m.rule_set, "")
	_object.rule_set_presets = rulePresets
	_object.restart = readRestart(m)
	return _object
end
--[[
	* M09-инвентарь-б (R1: weather-only минимум): grip подошвы погодного пресета → множитель
	 *  runSpeed игрока; нет пресета/поля → 1 (clear-матчи бит-в-бит). 
]]
local function weatherBootsGrip(cfg, weatherId)
	local wp = cfg.weather.presets[weatherId]
	if wp == nil then
		return 1
	end
	local g = asObj(wp)
	return num(g.boots_grip, 1)
end
local function readGameplay(b)
	local g = asObj(b["gameplay.json"])
	local sp = asObj(g.set_pieces)
	local _object = {
		version = str(g.version, ""),
	}
	local _left = "set_pieces"
	local _object_1 = {
		penalty = asObj(sp.penalty),
	}
	for _k, _v in sp do
		_object_1[_k] = _v
	end
	_object[_left] = _object_1
	_object.collision_physics = asObj(g.collision_physics)
	for _k, _v in g do
		_object[_k] = _v
	end
	return _object
end
--* T-BALL1: id эпохи из feature_flags.ball_physics_presets.era (null JSON/пусто = выкл → undefined). 
local function readEraId(ff)
	local presets = ff.ball_physics_presets
	if type(presets) == "table" then
		local era = presets.era
		if type(era) == "string" and era ~= "" then
			return era
		end
	end
	return nil
end
--* T-BALL1: индекс эпохи по id (-1 если нет). 
local function findEraIndex(reg, id)
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #reg.eras) then
				break
			end
			if reg.eras[i + 1].id == id then
				return i
			end
		end
	end
	return -1
end
--* T-BALL1: перечень id эпох (для текста ошибки валидации). 
local function eraIds(reg)
	local s = ""
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #reg.eras) then
				break
			end
			s = s .. (if i > 0 then ", " else "") .. reg.eras[i + 1].id
		end
	end
	return s
end
--* T-BALL1: разбор опционального ball_registry.json (tolerant; санити — в validateConfig). 
local function readBallRegistry(raw)
	local r = asObj(raw)
	local eras = {}
	local erasRaw = r.eras
	if isArray(erasRaw) then
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #erasRaw) then
					break
				end
				local _arg0 = erasRaw[i + 1]
				if not (type(_arg0) == "table") then
					continue
				end
				local e = asObj(erasRaw[i + 1])
				local ball = asObj(e.ball)
				local aero = asObj(e.aero)
				local kn = asObj(aero.knuckle)
				local cd = {}
				local rawCd = if isArray(aero.Cd_table) then (aero.Cd_table) else {}
				do
					local j = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							j += 1
						else
							_shouldIncrement_1 = true
						end
						if not (j < #rawCd) then
							break
						end
						local row = rawCd[j + 1]
						if isArray(row) and #row >= 2 then
							local _arg0_1 = { num(row[1], 0), num(row[2], 0) }
							table.insert(cd, _arg0_1)
						end
					end
				end
				local yrs = if isArray(e.years) then (e.years) else {}
				local win = if isArray(e.knuckle_window_mps) then (e.knuckle_window_mps) else {}
				local _arg0_1 = {
					id = str(e.id, ""),
					label = str(e.label, ""),
					years = { num(if #yrs > 0 then yrs[1] else 0, 0), num(if #yrs > 1 then yrs[2] else 0, 0) },
					panels = num(e.panels, 0),
					seam_length_cm = num(e.seam_length_cm, 0),
					vcrit_mps = num(e.vcrit_mps, 0),
					knuckle_window_mps = { num(if #win > 0 then win[1] else 0, 0), num(if #win > 1 then win[2] else 0, 0) },
					ball = {
						m = num(ball.m, 0),
						I = num(ball.I, 0),
						k_aero = num(ball.k_aero, 0),
					},
					aero = {
						Cd_table = cd,
						knuckle = {
							v_min = num(kn.v_min, 0),
							omega_max = num(kn.omega_max, 0),
							force_N = num(kn.force_N, 0),
							freq_hz = num(kn.freq_hz, 0),
							enabled = kn.enabled == true,
						},
					},
					sources = str(e.sources, ""),
					assumptions = str(e.assumptions, ""),
				}
				table.insert(eras, _arg0_1)
			end
		end
	end
	return {
		version = str(r.version, ""),
		eras = eras,
	}
end
--* T-BALL1: мерж эпохи в physics (масса/инерция/k_aero/Cd_table/knuckle; R/A/rho/g не трогаем). 
local function applyEra(p, era)
	p.ball.m = era.ball.m
	p.ball.I = era.ball.I
	p.ball.k_aero = era.ball.k_aero
	local cd = {}
	do
		local i = 0
		local _shouldIncrement = false
		while true do
			if _shouldIncrement then
				i += 1
			else
				_shouldIncrement = true
			end
			if not (i < #era.aero.Cd_table) then
				break
			end
			local row = era.aero.Cd_table[i + 1]
			local _arg0 = { row[1], row[2] }
			table.insert(cd, _arg0)
		end
	end
	p.aero.Cd_table = cd
	p.aero.knuckle = {
		v_min = era.aero.knuckle.v_min,
		omega_max = era.aero.knuckle.omega_max,
		force_N = era.aero.knuckle.force_N,
		freq_hz = era.aero.knuckle.freq_hz,
		enabled = era.aero.knuckle.enabled,
	}
end
--* M12: разбор каталога chaos-мутаций (mutations.json); дефолты при неполном объекте. 
local function readMutations(raw)
	local r = asObj(raw)
	local af = asObj(r.anti_frustration)
	local defsRaw = r.mutations
	local defs = {}
	if isArray(defsRaw) then
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #defsRaw) then
					break
				end
				local e = asObj(defsRaw[i + 1])
				local levelsRaw = e.levels
				local levels = {}
				if isArray(levelsRaw) then
					do
						local j = 0
						local _shouldIncrement_1 = false
						while true do
							if _shouldIncrement_1 then
								j += 1
							else
								_shouldIncrement_1 = true
							end
							if not (j < #levelsRaw) then
								break
							end
							local lv = asObj(levelsRaw[j + 1])
							local _arg0 = {
								duration_s = num(lv.duration_s, 0),
								mult = num(lv.mult, 0),
							}
							table.insert(levels, _arg0)
						end
					end
				end
				local scope = str(e.team_scope, "global")
				local _arg0 = {
					id = str(e.id, ""),
					team_scope = if scope == "team" then "team" else "global",
					priority = num(e.priority, 0),
					max_multiplier = num(e.max_multiplier, 1),
					effect_param = str(e.effect_param, ""),
					levels = levels,
				}
				table.insert(defs, _arg0)
			end
		end
	end
	return {
		enabled = r.enabled == true,
		max_per_match = num(r.max_per_match, 0),
		max_active = num(r.max_active, 0),
		max_multiplier = num(r.max_multiplier, 1),
		min_gap_seconds = num(r.min_gap_seconds, 0),
		anti_frustration = {
			min_match_seconds = num(af.min_match_seconds, 0),
			max_last_seconds = num(af.max_last_seconds, 0),
		},
		mutations = defs,
	}
end
--* Разбор bundle из 12 JSON-файлов (имена = имена файлов в config/). Без IO. 
local function parseConfigBundle(bundle)
	local b = asObj(bundle)
	local manifestRaw = asObj(b["manifest.json"])
	local orderRaw = manifestRaw.order
	local order = {}
	if isArray(orderRaw) then
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #orderRaw) then
					break
				end
				local _arg0 = str(orderRaw[i + 1], "")
				table.insert(order, _arg0)
			end
		end
	end
	local filesRaw = asObj(manifestRaw.files)
	local files = {}
	for _, k in objectKeys(filesRaw) do
		files[k] = str(filesRaw[k], "")
	end
	local manifest = {
		version = str(manifestRaw.version, ""),
		order = order,
		files = files,
		cfg_hash = str(manifestRaw.cfg_hash, ""),
	}
	-- T-BALL1: опциональный реестр эпох + флаг era (null = выкл; вкл = мерж профиля в physics).
	local featureFlags = asObj(b["feature_flags.json"])
	local ballRegistry = if b["ball_registry.json"] ~= nil then readBallRegistry(b["ball_registry.json"]) else nil
	local mutations = if b["mutations.json"] ~= nil then readMutations(b["mutations.json"]) else nil
	local physics = readPhysics(b)
	local eraId = readEraId(featureFlags)
	if eraId ~= nil and ballRegistry ~= nil then
		local eraIdx = findEraIndex(ballRegistry, eraId)
		if eraIdx >= 0 then
			applyEra(physics, ballRegistry.eras[eraIdx + 1])
		end
	end
	local cfg = {
		physics = physics,
		surfaces = readSurfaces(b),
		player = readPlayer(b),
		match = readMatch(b),
		gameplay = readGameplay(b),
		controls = asObj(b["Controls.json"]),
		weather = asObj(b["weather.json"]),
		stadiums = asObj(b["stadiums.json"]),
		featureFlags = featureFlags,
		ballRegistry = ballRegistry,
		mutations = mutations,
		manifest = manifest,
	}
	return {
		cfg = cfg,
		cfgHash = manifest.cfg_hash,
		version = manifest.version,
	}
end
--* Валидация инвариантов конфига (safe/range). Возвращает список ошибок; пустой = OK. 
local function validateConfig(cfg)
	local errors = {}
	local push = function(file, path, message)
		local _arg0 = {
			file = file,
			path = path,
			message = message,
		}
		table.insert(errors, _arg0)
	end
	local _binding = cfg.physics
	local ball = _binding.ball
	local fixed_dt = _binding.fixed_dt
	local ball_substeps = _binding.ball_substeps
	local ball_substeps_fast = _binding.ball_substeps_fast
	local sleep_ticks = _binding.sleep_ticks
	if not (ball.m > 0) then
		push("physics.json", "ball.m", "mass must be > 0")
	end
	if not (ball.R > 0) then
		push("physics.json", "ball.R", "radius must be > 0")
	end
	if not (ball.I > 0) then
		push("physics.json", "ball.I", "inertia must be > 0")
	end
	if not (ball.g > 0) then
		push("physics.json", "ball.g", "gravity must be > 0")
	end
	if not (ball.k_aero >= 0) then
		push("physics.json", "ball.k_aero", "k_aero must be >= 0")
	end
	if not (ball.k_omega >= 0) then
		push("physics.json", "ball.k_omega", "k_omega must be >= 0")
	end
	if not (ball.max_speed > 0) then
		push("physics.json", "ball.max_speed", "max_speed must be > 0")
	end
	if not (fixed_dt > 0) then
		push("physics.json", "fixed_dt", "fixed_dt must be > 0")
	end
	if not (ball_substeps >= 1) then
		push("physics.json", "ball_substeps", "ball_substeps must be >= 1")
	end
	if not (ball_substeps_fast >= ball_substeps) then
		push("physics.json", "ball_substeps_fast", "ball_substeps_fast must be >= ball_substeps")
	end
	if not (sleep_ticks >= 1) then
		push("physics.json", "sleep_ticks", "sleep_ticks must be >= 1")
	end
	local kn = cfg.physics.aero.knuckle
	if not (kn.freq_hz > 0) then
		push("physics.json", "aero.knuckle.freq_hz", "freq_hz must be > 0")
	end
	if not (kn.v_min > 0) then
		push("physics.json", "aero.knuckle.v_min", "v_min must be > 0")
	end
	if not (kn.omega_max > 0) then
		push("physics.json", "aero.knuckle.omega_max", "omega_max must be > 0")
	end
	if not (kn.force_N >= 0) then
		push("physics.json", "aero.knuckle.force_N", "force_N must be >= 0")
	end
	if not (cfg.physics.aero.Cl_max >= 0) then
		push("physics.json", "aero.Cl_max", "Cl_max must be >= 0")
	end
	if not (cfg.physics.aero.Cl_p > 0) then
		push("physics.json", "aero.Cl_p", "Cl_p must be > 0")
	end
	if not isArray(cfg.physics.aero.Cd_table) or #cfg.physics.aero.Cd_table < 2 then
		push("physics.json", "aero.Cd_table", "Cd_table must have >= 2 points")
	end
	if not (cfg.surfaces.e_min > 0 and cfg.surfaces.e_min <= 1) then
		push("surfaces.json", "e_min", "e_min must be in (0, 1]")
	end
	local surfNames = objectKeys(cfg.surfaces.surfaces)
	if #surfNames ~= 12 then
		push("surfaces.json", "surfaces", "expected 12 surfaces, got " .. tostring(#surfNames))
	end
	for _, name in surfNames do
		local s = cfg.surfaces.surfaces[name]
		if not s then
			continue
		end
		if not (s.mu > 0) then
			push("surfaces.json", "surfaces." .. name .. ".mu", "mu must be > 0")
		end
		if not (s.e5 > 0 and s.e5 <= 1) then
			push("surfaces.json", "surfaces." .. name .. ".e5", "e5 must be in (0, 1]")
		end
		if not (s.e_c >= 0) then
			push("surfaces.json", "surfaces." .. name .. ".e_c", "e_c must be >= 0")
		end
		if not (s.mu_r >= 0) then
			push("surfaces.json", "surfaces." .. name .. ".mu_r", "mu_r must be >= 0")
		end
		if not (s.a_roll >= 0) then
			push("surfaces.json", "surfaces." .. name .. ".a_roll", "a_roll must be >= 0")
		end
	end
	-- Стадионы ссылаются на существующие поверхности.
	local presets = (cfg.stadiums).presets or {}
	for _, id in objectKeys(presets) do
		local _sid = presets[id]
		if _sid ~= nil then
			_sid = _sid.surface_id
		end
		local sid = _sid
		if type(sid) == "string" and not (cfg.surfaces.surfaces[sid] ~= nil) then
			push("stadiums.json", "presets." .. id .. ".surface_id", "unknown surface_id: " .. sid)
		end
	end
	local formatNames = objectKeys(cfg.match.formats)
	if #formatNames == 0 then
		push("match.json", "formats", "no formats")
	end
	for _, name in formatNames do
		local f = cfg.match.formats[name]
		if not f then
			continue
		end
		if not (f.penalty_spot >= 0) then
			push("match.json", "formats." .. name .. ".penalty_spot", "penalty_spot must be >= 0")
		end
		if not (f.total_per_team >= 1) then
			push("match.json", "formats." .. name .. ".total_per_team", "total_per_team must be >= 1")
		end
		if not (cfg.match.rule_set_presets[f.default_rule_set] ~= nil) then
			push("match.json", "formats." .. name .. ".default_rule_set", "unknown rule_set: " .. f.default_rule_set)
		end
		-- R3.2: ключи рестартов присутствуют для каждого формата и валидны (R2).
		local okey = "" .. tostring(f.outfield_players)
		if not (cfg.match.restart.dist_m[okey] ~= nil) then
			push("match.json", "restart.dist_m", "missing dist_m for outfield_players=" .. okey)
		elseif not (cfg.match.restart.dist_m[okey] > 0) then
			push("match.json", "restart.dist_m." .. okey, "dist_m must be > 0")
		end
		-- R3.3: стенка свободного (K6) — ключ обязателен и >0 для каждого формата.
		if not (cfg.match.restart.wall_dist_m[okey] ~= nil) then
			push("match.json", "restart.wall_dist_m", "missing wall_dist_m for outfield_players=" .. okey)
		elseif not (cfg.match.restart.wall_dist_m[okey] > 0) then
			push("match.json", "restart.wall_dist_m." .. okey, "wall_dist_m must be > 0")
		end
		if not (cfg.match.restart.type[okey] ~= nil) then
			push("match.json", "restart.type", "missing type for outfield_players=" .. okey)
		else
			local rtyp = cfg.match.restart.type[okey]
			if rtyp ~= "goal_line" and rtyp ~= "corner_or_goal_kick" then
				push("match.json", "restart.type." .. okey, "unsupported restart type: " .. rtyp)
			end
		end
	end
	if cfg.match.restart.kickoffTeam ~= "conceding" then
		push("match.json", "restart.kickoff_team", "unsupported kickoff_team: " .. cfg.match.restart.kickoffTeam)
	end
	if cfg.match.restart.initialKickoffTeam ~= "seed_alternating" then
		push("match.json", "restart.initial_kickoff_team", "unsupported initial_kickoff_team: " .. cfg.match.restart.initialKickoffTeam)
	end
	if cfg.match.restart.retreat ~= "own_half" then
		push("match.json", "restart.retreat", "unsupported retreat: " .. cfg.match.restart.retreat)
	end
	local orderLen = #cfg.manifest.order
	if orderLen ~= MANIFEST_FILE_COUNT then
		push("manifest.json", "order", "expected " .. tostring(MANIFEST_FILE_COUNT) .. " files, got " .. tostring(orderLen))
	end
	if not (#cfg.manifest.cfg_hash == 64) then
		push("manifest.json", "cfg_hash", "cfg_hash must be sha256 hex (64 chars)")
	end
	if not (cfg.player.mass > 0) then
		push("player.json", "mass", "mass must be > 0")
	end
	if not (cfg.player.collider.r > 0) then
		push("player.json", "collider.r", "r must be > 0")
	end
	-- T-BALL1: реестр эпох мяча и флаг era (ball_registry.json).
	local ffPresets = cfg.featureFlags.ball_physics_presets
	if type(ffPresets) == "table" then
		local eraRaw = ffPresets.era
		if type(eraRaw) == "string" and eraRaw ~= "" then
			local regEra = cfg.ballRegistry
			if regEra == nil then
				push("ball_registry.json", "feature_flags.ball_physics_presets.era", 'era "' .. eraRaw .. '" задан, но ball_registry.json отсутствует в bundle')
			elseif findEraIndex(regEra, eraRaw) < 0 then
				push("ball_registry.json", "eras.id", 'unknown era "' .. eraRaw .. '"; available: ' .. eraIds(regEra))
			end
		end
	end
	local reg = cfg.ballRegistry
	if reg ~= nil then
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #reg.eras) then
					break
				end
				local era = reg.eras[i + 1]
				local at = function(field)
					return "eras[" .. era.id .. "]." .. field
				end
				if era.id == "" then
					push("ball_registry.json", at("id"), "id must be non-empty")
				end
				if not (era.ball.m > 0) then
					push("ball_registry.json", at("ball.m"), "mass must be > 0")
				end
				if not (era.ball.I > 0) then
					push("ball_registry.json", at("ball.I"), "I must be > 0")
				end
				if not (era.ball.k_aero >= 0) then
					push("ball_registry.json", at("ball.k_aero"), "k_aero must be >= 0")
				end
				local cd = era.aero.Cd_table
				if #cd < 2 then
					push("ball_registry.json", at("aero.Cd_table"), "need >= 2 points")
				else
					do
						local j = 0
						local _shouldIncrement_1 = false
						while true do
							if _shouldIncrement_1 then
								j += 1
							else
								_shouldIncrement_1 = true
							end
							if not (j < #cd) then
								break
							end
							if not (cd[j + 1][2] > 0) then
								push("ball_registry.json", at("aero.Cd_table"), "Cd must be > 0")
							end
							if j > 0 and not (cd[j + 1][1] > cd[j][1]) then
								push("ball_registry.json", at("aero.Cd_table"), "v must be strictly increasing")
							end
						end
					end
				end
				if not (era.aero.knuckle.v_min > 0) then
					push("ball_registry.json", at("aero.knuckle.v_min"), "v_min must be > 0")
				end
				if not (era.aero.knuckle.force_N >= 0) then
					push("ball_registry.json", at("aero.knuckle.force_N"), "force_N must be >= 0")
				end
				if not (era.aero.knuckle.freq_hz > 0) then
					push("ball_registry.json", at("aero.knuckle.freq_hz"), "freq_hz must be > 0")
				end
			end
		end
	end
	-- M12: каталог мутаций (mutations.json).
	local mut = cfg.mutations
	if mut ~= nil then
		if not (mut.max_per_match >= 1) then
			push("mutations.json", "max_per_match", "must be >= 1")
		end
		if not (mut.max_active >= 1) then
			push("mutations.json", "max_active", "must be >= 1")
		end
		if not (mut.max_multiplier >= 1) then
			push("mutations.json", "max_multiplier", "must be >= 1")
		end
		if not (mut.min_gap_seconds >= 0) then
			push("mutations.json", "min_gap_seconds", "must be >= 0")
		end
		if not (mut.anti_frustration.min_match_seconds >= 0) then
			push("mutations.json", "anti_frustration.min_match_seconds", "must be >= 0")
		end
		if not (mut.anti_frustration.max_last_seconds >= 0) then
			push("mutations.json", "anti_frustration.max_last_seconds", "must be >= 0")
		end
		local seen = {}
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #mut.mutations) then
					break
				end
				local def = mut.mutations[i + 1]
				local at = function(field)
					return "mutations[" .. def.id .. "]." .. field
				end
				if def.id == "" then
					push("mutations.json", "id", "id must be non-empty")
				end
				if seen[def.id] == true then
					push("mutations.json", at("id"), "duplicate id")
				end
				seen[def.id] = true
				if not (def.max_multiplier >= 1) then
					push("mutations.json", at("max_multiplier"), "max_multiplier must be >= 1")
				end
				if def.effect_param == "" then
					push("mutations.json", at("effect_param"), "effect_param must be non-empty")
				end
				if #def.levels < 1 then
					push("mutations.json", at("levels"), "need >= 1 level")
				end
				do
					local j = 0
					local _shouldIncrement_1 = false
					while true do
						if _shouldIncrement_1 then
							j += 1
						else
							_shouldIncrement_1 = true
						end
						if not (j < #def.levels) then
							break
						end
						local lv = def.levels[j + 1]
						if not (lv.duration_s > 0) then
							push("mutations.json", at("levels[" .. tostring(j) .. "].duration_s"), "duration_s must be > 0")
						end
						if not (lv.mult > 0) then
							push("mutations.json", at("levels[" .. tostring(j) .. "].mult"), "mult must be > 0")
						end
					end
				end
			end
		end
	end
	return errors
end
--[[
	*
	 * Выбор формата матча (3v3/5v5/11v11): формат побеждает глобальный match.rule_set.
	 * Возвращает null, если formatId неизвестен (плюс ошибка в errors).
	 
]]
local function resolveFormat(cfg, formatId, errors)
	local format = cfg.match.formats[formatId]
	if not format then
		if errors then
			local _errors = errors
			local _arg0 = {
				file = "match.json",
				path = "formats." .. formatId,
				message = "unknown formatId: " .. formatId,
			}
			table.insert(_errors, _arg0)
		end
		return nil
	end
	local rulePreset = cfg.match.rule_set_presets[format.default_rule_set]
	if not rulePreset then
		if errors then
			local _errors = errors
			local _arg0 = {
				file = "match.json",
				path = "formats." .. formatId .. ".default_rule_set",
				message = "unknown rule_set: " .. format.default_rule_set,
			}
			table.insert(_errors, _arg0)
		end
		return nil
	end
	local _object = table.clone(cfg.match.field)
	setmetatable(_object, nil)
	local field = _object
	field.length = format.field[1]
	field.width = format.field[2]
	field.half_x = format.field[1] / 2
	field.half_z = format.field[2] / 2
	local _object_1 = table.clone(cfg.match.goal)
	setmetatable(_object_1, nil)
	local goal = _object_1
	goal.width = format.goal[1]
	goal.height = format.goal[2]
	goal.half_width = format.goal[1] / 2
	-- M09-инвентарь: сечение штанг per-format (5v5-футзал 0.04, иначе общий 0.06).
	goal.post_r = format.post_r
	return {
		field = field,
		goal = goal,
		penaltySpot = format.penalty_spot,
		ballPreset = format.ball_preset,
		defaultRuleSet = format.default_rule_set,
		ruleSet = rulePreset,
		format = format,
	}
end
--* sec → тики (60 Гц) по fixed_dt из конфига. 
local function secToTicks(seconds, fixedDt)
	-- Половина от нуля (как Luau math.round), но без global math — для Node вне тестового полифилла.
	local q = seconds / fixedDt
	local trunc = q - (q % 1)
	if q >= 0 then
		return trunc + (if q - trunc >= 0.5 then 1 else 0)
	end
	return trunc - (if trunc - q >= 0.5 then 1 else 0)
end
--* Получить поверхность по id; null для неизвестного. 
local function getSurface(cfg, surfaceId)
	return cfg.surfaces.surfaces[surfaceId]
end
return {
	weatherBootsGrip = weatherBootsGrip,
	parseConfigBundle = parseConfigBundle,
	validateConfig = validateConfig,
	resolveFormat = resolveFormat,
	secToTicks = secToTicks,
	getSurface = getSurface,
	MANIFEST_FILE_COUNT = MANIFEST_FILE_COUNT,
	STANDARD_KEYBOARD_ACTION_COUNT = STANDARD_KEYBOARD_ACTION_COUNT,
}
