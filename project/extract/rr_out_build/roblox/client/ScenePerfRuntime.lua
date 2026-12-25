-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/client/ScenePerfRuntime.ts — подключение H10.6 к визуалу Roblox-клиента.
-- Применяет EffectiveQualityBudget: view-frustum culling + дистанционный LOD к маркерам игроков
-- (RobloxUI создаёт их в MutangolArcadeVisuals), пул частиц (след мяча) и лимит одновременных звуков.
-- Не меняет RobloxUI.ts и не влияет на геймплей/приём снапшотов (Zero-Teleport/D13 не затрагиваются).
local strStartsWith = TS.import(script, game:GetService("ReplicatedStorage"), "shared", "luau").strStartsWith
local _SceneCulling = TS.import(script, script.Parent, "SceneCulling")
local evaluateCull = _SceneCulling.evaluateCull
local makeViewCamera = _SceneCulling.makeViewCamera
local ParticlePool = TS.import(script, script.Parent, "ParticlePool").ParticlePool
local _QualityPresets = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "QualityPresets")
local getPerfBudgets = _QualityPresets.getPerfBudgets
local getVisualFxTokens = _QualityPresets.getVisualFxTokens
local VISUALS_FOLDER_NAME = "MutangolArcadeVisuals"
local MARKER_PREFIX = "Ring_"
local PARTICLE_FOLDER_NAME = "MutangolArcadeParticles"
local AUDIO_FOLDER_NAME = "MutangolArcadeAudio"
--* Геометрический размер частицы (studs), не лимит/порог/цвет. 
local PARTICLE_SIZE_STUDS = 0.12
local ScenePerfRuntime
do
	ScenePerfRuntime = setmetatable({}, {
		__tostring = function()
			return "ScenePerfRuntime"
		end,
	})
	ScenePerfRuntime.__index = ScenePerfRuntime
	function ScenePerfRuntime.new(...)
		local self = setmetatable({}, ScenePerfRuntime)
		return self:constructor(...) or self
	end
	function ScenePerfRuntime:constructor(controller)
		self.markers = {}
		self.markerOrder = {}
		self.visibleObjects = 0
		self.totalObjects = 0
		self.controller = controller
		self.workspace = game:GetService("Workspace")
		local ok, service = pcall(function()
			return game:GetService("SoundService")
		end)
		self.soundService = if ok then service else nil
		local fx = getVisualFxTokens()
		local perf = getPerfBudgets()
		self.trailSpeedThresholdMps = fx.trailSpeedThresholdMps
		local folder = Instance.new("Folder")
		folder.Name = PARTICLE_FOLDER_NAME
		folder.Parent = self.workspace
		self.particleFolder = folder
		self.particles = ParticlePool.new(folder, perf.maxParticles, fx.particleLifetimeSec, fx.particleColorHex, PARTICLE_SIZE_STUDS)
	end
	function ScenePerfRuntime:applyFrame(view, camera, dt)
		local budget = self.controller:getEffectiveBudget()
		self.particles:setActiveLimit(budget.maxParticles)
		self.particles:update(dt)
		local vx = view.ball.vel.x
		local vy = view.ball.vel.y
		local vz = view.ball.vel.z
		local ballSpeed = math.sqrt(vx * vx + vy * vy + vz * vz)
		if self.trailSpeedThresholdMps > 0 and ballSpeed >= self.trailSpeedThresholdMps then
			self.particles:emit(view.ball.pos, {
				x = 0,
				y = 0,
				z = 0,
			})
		end
		self:applyMarkerCulling(camera, budget.drawDistanceM, budget.lodDistanceM)
	end
	function ScenePerfRuntime:discoverMarkers(folder)
		local children = folder:GetChildren()
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #children) then
					break
				end
				local child = children[i + 1]
				if not strStartsWith(child.Name, MARKER_PREFIX) then
					continue
				end
				if self.markers[child.Name] ~= nil then
					continue
				end
				local ring = child
				local outline = ring:FindFirstChildOfClass("Highlight")
				self.markers[child.Name] = {
					ring = ring,
					outline = outline,
					hidden = false,
					lodFar = false,
					lodInitialized = false,
				}
				local _markerOrder = self.markerOrder
				local _name = child.Name
				table.insert(_markerOrder, _name)
			end
		end
	end
	function ScenePerfRuntime:applyMarkerCulling(camera, drawDistanceM, lodDistanceM)
		local folder = self.workspace:FindFirstChild(VISUALS_FOLDER_NAME)
		if folder == nil then
			self.visibleObjects = 0
			self.totalObjects = 0
			return nil
		end
		self:discoverMarkers(folder)
		if camera == nil then
			self.visibleObjects = #self.markerOrder
			self.totalObjects = #self.markerOrder
			return nil
		end
		local cf = camera.CFrame
		local pos = cf.Position
		local look = cf.LookVector
		local right = cf.RightVector
		local up = cf.UpVector
		local viewport = camera.ViewportSize
		local aspect = 1
		if viewport.Y > 0 and viewport.X > 0 then
			aspect = viewport.X / viewport.Y
		end
		local viewCam = makeViewCamera({
			x = pos.X,
			y = pos.Y,
			z = pos.Z,
		}, {
			x = look.X,
			y = look.Y,
			z = look.Z,
		}, {
			x = right.X,
			y = right.Y,
			z = right.Z,
		}, {
			x = up.X,
			y = up.Y,
			z = up.Z,
		}, camera.FieldOfView, aspect)
		local visible = 0
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.markerOrder) then
					break
				end
				local marker = self.markers[self.markerOrder[i + 1]]
				if marker == nil then
					continue
				end
				local ringPos = marker.ring.Position
				local decision = evaluateCull({
					x = ringPos.X,
					y = ringPos.Y,
					z = ringPos.Z,
				}, viewCam, drawDistanceM, lodDistanceM)
				if not decision.visible then
					if not marker.hidden then
						marker.ring.Parent = nil
						marker.hidden = true
					end
					continue
				end
				if marker.hidden then
					marker.ring.Parent = folder
					marker.hidden = false
				end
				visible += 1
				local far = decision.lod == "far"
				if not marker.lodInitialized or marker.lodFar ~= far then
					marker.lodFar = far
					marker.lodInitialized = true
					local outline = marker.outline
					if outline ~= nil then
						outline.Enabled = not far
					else
						marker.outline = marker.ring:FindFirstChildOfClass("Highlight")
						if marker.outline ~= nil then
							marker.outline.Enabled = not far
						end
					end
				end
			end
		end
		self.visibleObjects = visible
		self.totalObjects = #self.markerOrder
	end
	function ScenePerfRuntime:enforceSoundLimit()
		local limit = self.controller:getEffectiveBudget().maxSimultaneousSounds
		local service = self.soundService
		if service == nil then
			return nil
		end
		local folder = service:FindFirstChild(AUDIO_FOLDER_NAME)
		if folder == nil then
			return nil
		end
		local children = folder:GetChildren()
		local playing = {}
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #children) then
					break
				end
				local child = children[i + 1]
				if child:IsA("Sound") and child.IsPlaying then
					table.insert(playing, child)
				end
			end
		end
		local excess = #playing - limit
		do
			local i = #playing - 1
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i -= 1
				else
					_shouldIncrement = true
				end
				if not (i >= 0 and excess > 0) then
					break
				end
				local snd = playing[i + 1]
				pcall(function()
					return snd:Stop()
				end)
				excess -= 1
			end
		end
	end
	function ScenePerfRuntime:getActiveParticles()
		return self.particles:getActiveCount()
	end
	function ScenePerfRuntime:getParticleCapacity()
		return self.particles:getCapacity()
	end
	function ScenePerfRuntime:getObjectStats()
		return {
			visible = self.visibleObjects,
			total = self.totalObjects,
		}
	end
	function ScenePerfRuntime:dispose()
		self.particles:clear()
		pcall(function()
			return self.particleFolder:Destroy()
		end)
		self:markersReset()
	end
	function ScenePerfRuntime:markersReset()
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #self.markerOrder) then
					break
				end
				self.markers[self.markerOrder[i + 1]] = nil
			end
		end
		while #self.markerOrder > 0 do
			local _exp = self.markerOrder
			_exp[#_exp] = nil
		end
	end
end
return {
	ScenePerfRuntime = ScenePerfRuntime,
}
