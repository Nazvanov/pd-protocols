// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

contract Exchange {
    struct Record {
        address owner;
        bytes m1;
        bytes32 h1;
        bytes32 hStar;
        bytes s1;
        bool exists;
    }

    uint256 public nextId;
    mapping(uint256 => Record) private records;
    mapping(uint256 => mapping(address => bool)) public allowed;
    mapping(uint256 => mapping(address => bool)) public requested;
    mapping(uint256 => bytes) public m2;
    mapping(uint256 => bytes) public s2;

    event Recorded(uint256 indexed id, address indexed owner);
    event Requested(uint256 indexed id, address indexed who);
    event Approved(uint256 indexed id, address indexed who);

    function recordData(
        bytes calldata _m1,
        bytes32 _h1,
        bytes32 _hStar,
        bytes calldata _s1,
        address[] calldata acl
    ) external returns (uint256 id) {
        id = nextId++;
        Record storage r = records[id];
        r.owner = msg.sender;
        r.m1 = _m1;
        r.h1 = _h1;
        r.hStar = _hStar;
        r.s1 = _s1;
        r.exists = true;
        for (uint256 i = 0; i < acl.length; i++) {
            allowed[id][acl[i]] = true;
        }
        emit Recorded(id, msg.sender);
    }

    function requestAccess(uint256 id, bytes32 h2) external {
        require(records[id].exists, "no record");
        require(records[id].h1 == h2, "hash mismatch");
        require(allowed[id][msg.sender], "denied");
        requested[id][msg.sender] = true;
        emit Requested(id, msg.sender);
    }

    function approveRequest(uint256 id, address to, bytes calldata _m2, bytes calldata _s2) external {
        require(records[id].owner == msg.sender, "not owner");
        require(requested[id][to], "no request");
        m2[id] = _m2;
        s2[id] = _s2;
        emit Approved(id, to);
    }

    function getRecord(uint256 id) external view returns (bytes memory, bytes32, bytes32, bytes memory) {
        Record storage r = records[id];
        require(r.exists, "no record");
        require(r.owner == msg.sender || allowed[id][msg.sender], "denied");
        return (r.m1, r.h1, r.hStar, r.s1);
    }

    function getM2(uint256 id) external view returns (bytes memory, bytes memory) {
        require(allowed[id][msg.sender], "denied");
        return (m2[id], s2[id]);
    }

    function verifyEcdsa(bytes32 digest, bytes calldata sig) external pure returns (address) {
        require(sig.length == 65, "bad sig");
        return ecrecover(digest, uint8(sig[64]), bytes32(sig[0:32]), bytes32(sig[32:64]));
    }
}