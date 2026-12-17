#![no_std]
//! Writes one entry of each storage kind so `rootkeep` has real keys to track.
use soroban_sdk::{contract, contractimpl, contracttype, symbol_short, Env};

#[contracttype]
pub enum DataKey {
    Admin,
    Counter(u32),
}

#[contract]
pub struct TtlFixture;

#[contractimpl]
impl TtlFixture {
    pub fn init(env: Env) {
        env.storage().persistent().set(&symbol_short!("Config"), &1u32);
        env.storage().persistent().set(&DataKey::Admin, &2u32);
        env.storage().persistent().set(&DataKey::Counter(7), &3u32);
        env.storage().temporary().set(&symbol_short!("Nonce"), &4u32);
    }
}
