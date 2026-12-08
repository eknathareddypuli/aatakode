enum C{R,G,B}
fn main(){ let c=C::R; match c{ C::R=>println!("r"), C::G=>println!("g") } }