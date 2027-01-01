/// Scene metadata stored on UserNode: screens, lights, portals, behaviors,
/// interaction points, folders, avatars, and atmosphere. Media bytes never enter the canister.
import Text "mo:core/Text";
import Result "mo:core/Result";
import Types "../common/types";

module {
  public let MAX_SCREENS : Nat = 32;
  public let MAX_LIGHTS : Nat = 16;
  public let MAX_FOLDERS : Nat = 128;
  public let MAX_SCENE_LABELS : Nat = 512;
  public let MAX_BEHAVIORS : Nat = 64;
  public let MAX_INTERACTIONS : Nat = 128;
  public let MAX_AVATARS : Nat = 16;
  public let MAX_PORTALS : Nat = 32;

  public func screenUrlAllowed(url : Text) : Bool {
    if (url.size() == 0 or url.size() > 2048) { return false };
    if (url.startsWith(#text "https://")) { return true };
    url.startsWith(#text "http://localhost")
      or url.startsWith(#text "http://127.0.0.1")
      or url.startsWith(#text "http://[::1]")
  };

  public func screenModeAllowed(mode : Text) : Bool {
    mode == "auto" or mode == "video" or mode == "webpage"
  };

  public func screensAllowed(screens : [Types.ScreenMetadata]) : Result.Result<(), Text> {
    if (screens.size() > MAX_SCREENS) { return #err("Too many screens") };
    for (screen in screens.values()) {
      if (screen.screenId.size() == 0 or screen.screenId.size() > 80) {
        return #err("Invalid screen id");
      };
      if (not screenUrlAllowed(screen.url)) {
        return #err("Invalid screen URL");
      };
      if (not screenModeAllowed(screen.mode)) {
        return #err("Invalid screen mode");
      };
      if (screen.title.size() > 80) {
        return #err("Screen title is too long");
      };
      if (not Types.positionAllowed(screen.position) or not Types.rotationAllowed(screen.rotation) or not Types.scaleAllowed(screen.scale)) {
        return #err("Invalid screen pose");
      };
    };
    #ok(())
  };

  public func atmosphereAllowed(config : Types.AtmosphereConfig) : Bool {
    config.skyPreset.size() > 0 and config.skyPreset.size() <= 24
      and config.horizonShell.size() <= 24
      and config.zenith.size() <= 16
      and config.horizon.size() <= 16
      and config.ground.size() <= 16
      and Types.finiteFloat(config.sunAzimuth)
      and Types.finiteFloat(config.sunElevation)
      and Types.finiteFloat(config.sunIntensity)
      and Types.finiteFloat(config.ambientIntensity)
      and Types.finiteFloat(config.hemisphereIntensity)
      and Types.finiteFloat(config.fogDensity)
      and Types.finiteFloat(config.fogNear)
      and Types.finiteFloat(config.fogFar)
  };

  public func lightAllowed(light : Types.WorldLight) : Bool {
    light.lightId.size() > 0 and light.lightId.size() <= 80
      and (light.kind == "point" or light.kind == "spot")
      and light.fixture.size() <= 32
      and light.color.size() <= 16
      and Types.positionAllowed(light.position)
      and Types.rotationAllowed(light.rotation)
      and Types.finiteFloat(light.intensity)
      and Types.finiteFloat(light.distance)
      and Types.finiteFloat(light.angle)
      and Types.finiteFloat(light.penumbra)
  };

  public func lightsAllowed(lights : [Types.WorldLight]) : Result.Result<(), Text> {
    if (lights.size() > MAX_LIGHTS) { return #err("Too many lights") };
    for (light in lights.values()) {
      if (not lightAllowed(light)) { return #err("Invalid light") };
    };
    #ok(())
  };

  public func foldersAllowed(folders : [Types.OutlinerFolder]) : Result.Result<(), Text> {
    if (folders.size() > MAX_FOLDERS) { return #err("Too many folders") };
    for (folder in folders.values()) {
      if (not Types.outlinerFolderAllowed(folder)) { return #err("Invalid folder") };
    };
    #ok(())
  };

  public func sceneMetaAllowed(entries : [Types.KhetSceneMeta]) : Result.Result<(), Text> {
    if (entries.size() > MAX_SCENE_LABELS) { return #err("Too many scene labels") };
    for (entry in entries.values()) {
      if (not Types.khetSceneMetaAllowed(entry)) { return #err("Invalid scene label") };
    };
    #ok(())
  };

  public func behaviorAllowed(behavior : Types.ObjectBehavior) : Bool {
    behavior.khetId.size() > 0 and behavior.khetId.size() <= 80
      and (behavior.kind == "door" or behavior.kind == "light_switch" or behavior.kind == "seat" or behavior.kind == "teleport_pad" or behavior.kind == "info_sign")
      and behavior.title.size() <= 80
      and behavior.body.size() <= 400
      and behavior.lightIds.size() <= 16
      and Types.finiteFloat(behavior.autoCloseMs)
      and Types.finiteFloat(behavior.seatHeight)
      and Types.finiteFloat(behavior.seatFacing)
      and Types.positionAllowed(behavior.targetPosition)
      and Types.rotationAllowed(behavior.targetRotation)
  };

  public func behaviorsAllowed(behaviors : [Types.ObjectBehavior]) : Result.Result<(), Text> {
    if (behaviors.size() > MAX_BEHAVIORS) { return #err("Too many behaviors") };
    for (behavior in behaviors.values()) {
      if (not behaviorAllowed(behavior)) { return #err("Invalid behavior") };
    };
    #ok(())
  };

  public func interactionsAllowed(points : [Types.InteractionPoint]) : Result.Result<(), Text> {
    if (points.size() > MAX_INTERACTIONS) { return #err("Too many interaction points") };
    for (point in points.values()) {
      if (not Types.interactionPointAllowed(point)) { return #err("Invalid interaction point") };
    };
    #ok(())
  };

  public func avatarsAllowed(avatars : [Types.StandardAvatar]) : Result.Result<(), Text> {
    if (avatars.size() > MAX_AVATARS) { return #err("Too many standard avatars") };
    for (avatar in avatars.values()) {
      if (not Types.standardAvatarAllowed(avatar)) { return #err("Invalid standard avatar") };
    };
    #ok(())
  };

  public func portalsAllowed(portals : [Types.PortalMetadata]) : Result.Result<(), Text> {
    if (portals.size() > MAX_PORTALS) { return #err("Too many portals") };
    for (portal in portals.values()) {
      if (portal.portalId.size() == 0 or portal.portalId.size() > 80) { return #err("Invalid portal") };
      if (portal.mode != "door" and portal.mode != "barrier") { return #err("Invalid portal mode") };
      if (portal.destinationMode != "fixed" and portal.destinationMode != "dialable") { return #err("Invalid destination mode") };
      if (not Types.positionAllowed(portal.position) or not Types.rotationAllowed(portal.rotation) or not Types.positionAllowed(portal.windowOffset)) {
        return #err("Invalid portal");
      };
      if (not Types.finiteFloat(portal.openRange) or not Types.finiteFloat(portal.closeRange) or not Types.finiteFloat(portal.windowWidth) or not Types.finiteFloat(portal.windowHeight)) {
        return #err("Invalid portal");
      };
      switch (portal.targetPortalId) {
        case (?id) { if (id.size() > 80) { return #err("Invalid portal") } };
        case null {};
      };
    };
    #ok(())
  };
};
