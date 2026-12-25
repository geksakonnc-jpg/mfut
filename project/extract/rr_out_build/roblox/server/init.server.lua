-- Compiled with roblox-ts v2.3.0
local TS = require(game:GetService("ReplicatedStorage"):WaitForChild("rbxts_include"):WaitForChild("RuntimeLib"))
-- roblox/server/index.server.ts — серверная точка входа Roblox Arcade MVP.
-- configBundle → parseConfigBundle → validateConfig → один cfg для MatchSim и ActionResolver.
-- Ошибка валидации конфига → лог и остановка (сервер не создаёт матч/Remotes).
local _ConfigLoader = TS.import(script, game:GetService("ReplicatedStorage"), "core", "config", "ConfigLoader")
local parseConfigBundle = _ConfigLoader.parseConfigBundle
local validateConfig = _ConfigLoader.validateConfig
local ROBLOX_CONFIG_BUNDLE = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "configBundle").ROBLOX_CONFIG_BUNDLE
local getServerRemotes = TS.import(script, game:GetService("ReplicatedStorage"), "arcade_shared", "Remotes").getServerRemotes
local ArcadeMatch = TS.import(script, game:GetService("ServerScriptService"), "server", "ArcadeMatch").ArcadeMatch
local function bootstrap()
	local parsed = parseConfigBundle(ROBLOX_CONFIG_BUNDLE)
	local errors = validateConfig(parsed.cfg)
	if #errors > 0 then
		warn("[Mutangol] config validation failed (" .. tostring(#errors) .. " error(s)); server stopped")
		do
			local i = 0
			local _shouldIncrement = false
			while true do
				if _shouldIncrement then
					i += 1
				else
					_shouldIncrement = true
				end
				if not (i < #errors) then
					break
				end
				local e = errors[i + 1]
				warn("[" .. e.file .. "] " .. e.path .. ": " .. e.message)
			end
		end
		return nil
	end
	local remotes = getServerRemotes()
	local match = ArcadeMatch.new(parsed.cfg, remotes)
	-- Подписка на входящий поток `input`; playerId назначает ArcadeMatch по слоту.
	remotes.input.OnServerEvent:Connect(function(player, ...)
		local args = { ... }
		match:handleInput(player, args[1])
	end)
	remotes.resync.OnServerEvent:Connect(function(player)
		match:handleResync(player)
	end)
	-- Управление: выбор режима/формата (A/C, 3v3/5v5) и рематч.
	remotes.control.OnServerEvent:Connect(function(player, ...)
		local args = { ... }
		match:handleControl(player, args[1])
	end)
	match:start()
end
bootstrap()
