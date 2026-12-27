// Open Directory Standard types and defaults.
// Any canister that implements the query methods in docs/open-directory-standard.md
// can serve as an alternative directory in the Otherland client.

import Principal "mo:core/Principal";
import Text "mo:core/Text";

module {

  public let PROTOCOL_VERSION : Text = "1.0.0";
  public let DEFAULT_DIRECTORY_NAME : Text = "Otherland";
  public let DEFAULT_DIRECTORY_DESCRIPTION : Text =
    "Official Otherland Network directory for registered nodes and worlds.";

  public type DirectoryCapabilities = {
    provisioning : Bool;
    wasmRegistry : Bool;
    adminManagement : Bool;
  };

  public type DirectoryInfo = {
    name : Text;
    description : Text;
    protocolVersion : Text;
    capabilities : DirectoryCapabilities;
  };

  public type DirectoryNode = {
    canisterId : Principal;
    owner : Principal;
    isPublic : Bool;
    username : Text;
    title : ?Text;
  };

  public func otherlandCapabilities() : DirectoryCapabilities {
    {
      provisioning = true;
      wasmRegistry = true;
      adminManagement = true;
    }
  };

  public func otherlandDirectoryInfo() : DirectoryInfo {
    {
      name = DEFAULT_DIRECTORY_NAME;
      description = DEFAULT_DIRECTORY_DESCRIPTION;
      protocolVersion = PROTOCOL_VERSION;
      capabilities = otherlandCapabilities();
    }
  };

  public func minimalCapabilities() : DirectoryCapabilities {
    {
      provisioning = false;
      wasmRegistry = false;
      adminManagement = false;
    }
  };
};
