export class Tile {
    id;
    walkable;
    breakable;
    constructor(id, walkable, breakable) {
        this.id = id;
        this.walkable = walkable;
        this.breakable = breakable;
    }
}
