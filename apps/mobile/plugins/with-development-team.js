const { IOSConfig, withXcodeProject } = require("expo/config-plugins");

/**
 * Gives every target the signing team in `ios.appleTeamId`. Expo's own setting runs before the
 * plugins below add the extensions, so list this first: mods run in reverse order.
 */
function withDevelopmentTeam(config) {
  return withXcodeProject(config, (config) => {
    config.modResults = applyDevelopmentTeam(config.modResults, config.ios?.appleTeamId);
    return config;
  });
}

function applyDevelopmentTeam(project, team) {
  return team ? IOSConfig.DevelopmentTeam.updateDevelopmentTeamForPbxproj(project, team) : project;
}

module.exports = withDevelopmentTeam;
module.exports.applyDevelopmentTeam = applyDevelopmentTeam;
