import Test "mo:test";
import Principal "mo:core/Principal";
import Text "mo:core/Text";
import Types "../src/otherland_network/types";
import Social "../src/otherland_network/social";

Test.suite("Cardinal Canister Tests", func() {

  Test.test("Types - should define Position type", func() {
    let position : Types.Position = (1.0, 2.0, 3.0);
    assert true;
  });

  Test.test("Types - should define Size type", func() {
    let size : Types.Size = (10.0, 20.0, 30.0);
    assert true;
  });

  Test.test("Types - should define Scale type", func() {
    let scale : Types.Scale = (0.5, 0.5, 0.5);
    assert true;
  });

  Test.test("Types - should create KhetMetadata", func() {
    let khet : Types.KhetMetadata = {
      khetId = "test-khet";
      khetType = "scene-object";
      gltfDataSize = 1024;
      gltfDataRef = null;
      position = (0.0, 0.0, 0.0);
      originalSize = (1.0, 1.0, 1.0);
      scale = (1.0, 1.0, 1.0);
      rotation = null;
      textures = null;
      animations = null;
      code = null;
      hash = "test-hash";
    };
    assert (khet.khetId == "test-khet");
  });

  Test.test("Types - should create NodeStatus", func() {
    let status : Types.NodeStatus = {
      canisterId = Principal.fromText("aaaaa-aa");
      isPublic = true;
      cycles = 1000000;
    };
    assert (status.isPublic == true);
  });

  Test.test("Types - should create NodeAccessRequest and access modes", func() {
    let request : Types.NodeAccessRequest = {
      from = Principal.fromText("aaaaa-aa");
      owner = Principal.fromText("2vxsx-fae");
      timestamp = 1;
    };
    let publicMode : Types.NodeAccessMode = #public_;
    let friendsMode : Types.NodeAccessMode = #friends;
    let allowlistMode : Types.NodeAccessMode = #allowlist;
    assert (request.owner == Principal.fromText("2vxsx-fae"));
    assert (Social.isPublicMode(publicMode));
    assert (not Social.isPublicMode(friendsMode));
    assert (Social.accessModeLabel(allowlistMode) == "allowlist");
  });

  Test.test("Social - username matching is case-insensitive", func() {
    assert (Social.usernamesMatch("Ada", "ada"));
    assert (Social.normalizeUsername("OtherLand") == "otherland");
    assert (not Social.usernamesMatch("Ada", "Bob"));
  });

  Test.test("Social - public visibility maps to access modes", func() {
    assert (Social.isPublicMode(Social.accessModeFromPublic(true)));
    assert (not Social.isPublicMode(Social.accessModeFromPublic(false)));
    assert (Social.accessModeLabel(Social.accessModeFromPublic(false)) == "allowlist");
  });

  Test.test("Social - invite helpers keep legacy tokens and bound active links", func() {
    assert (Social.MAX_ACTIVE_INVITES == 10);
    assert (Social.looksLikeLegacyInviteToken("3-1730000000000000000"));
    assert (not Social.looksLikeLegacyInviteToken("a1b2c3d4e5"));
    assert (Social.INVITE_TTL_NS == 604_800_000_000_000);
  });

  Test.test("Social - access request collections stay bounded", func() {
    assert (Social.MAX_ACCESS_REQUESTS_PER_OWNER == 50);
    assert (Social.MAX_OUTGOING_ACCESS_REQUESTS == 20);
  });

  Test.test("Social - audit log pagination returns newest entries first", func() {
    let user = Principal.fromText("aaaaa-aa");
    let entries : [Types.AuditLogEntry] = [
      { timestamp = 1; user; action = "one"; details = "first" },
      { timestamp = 2; user; action = "two"; details = "second" },
      { timestamp = 3; user; action = "three"; details = "third" },
    ];
    let page = Social.pageAuditLog(entries, 0, 2);
    assert (page.size() == 2);
    assert (page[0].action == "three");
    assert (page[1].action == "two");
    let next = Social.pageAuditLog(entries, 2, 2);
    assert (next.size() == 1);
    assert (next[0].action == "one");
    assert (Social.pageAuditLog(entries, 9, 2).size() == 0);
    assert (Social.clampAuditLimit(0) == Social.MAX_AUDIT_PAGE);
  });

  Test.test("Principal operations - should work with principals", func() {
    let p1 = Principal.fromText("aaaaa-aa");
    let p2 = Principal.fromText("aaaaa-aa");
    assert (Principal.equal(p1, p2));
  });

  Test.test("Text operations - should handle text", func() {
    let greeting = "Hello Otherland!";
    assert (Text.size(greeting) > 0);
  });

});
